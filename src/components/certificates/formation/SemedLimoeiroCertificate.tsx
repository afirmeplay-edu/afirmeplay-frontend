import { useEffect, useState } from 'react';
import { toDataURL } from 'qrcode';
import type { FormationCertificateEvent, FormationParticipant } from '@/types/formation-certificates';
import {
  formatFormationHours,
  resolveFormationPresentation,
  semedArtworkUrl,
  semedBackHeading,
  semedBodyText,
} from './semedLimoeiroDesign';

const SEMED_BODY_MAX_CQW = 1.55;
const SEMED_BODY_MIN_CQW = 1.05;

interface Props {
  event: FormationCertificateEvent;
  participant?: FormationParticipant | null;
}

function validationLink(verifyUrl: string, code: string) {
  const base = verifyUrl.trim().replace(/\/$/, '');
  if (!base) return '';
  if (base.endsWith(code)) return base;
  return `${base}/${encodeURIComponent(code)}`;
}

function estimateSemedBodyCqw(text: string): { cqw: number; overflow: boolean } {
  const length = text.trim().length;
  if (length <= 160) return { cqw: SEMED_BODY_MAX_CQW, overflow: false };
  if (length <= 220) return { cqw: 1.35, overflow: false };
  if (length <= 280) return { cqw: 1.2, overflow: false };
  if (length <= 340) return { cqw: SEMED_BODY_MIN_CQW, overflow: false };
  return { cqw: SEMED_BODY_MIN_CQW, overflow: true };
}

export function SemedLimoeiroCertificate({ event, participant }: Props) {
  const presentation = resolveFormationPresentation(event);
  const hours = (event.topics || []).reduce((sum, topic) => sum + Number(topic.hours || 0), 0);
  const name = participant?.name || 'Nome do participante';
  const code = participant?.certificateCode || 'código-pendente';
  const hoursLabel = `${formatFormationHours(hours)} horas`;
  const bodyText = semedBodyText(event);
  const bodyFit = estimateSemedBodyCqw(bodyText);
  const link = event.verifyUrl ? validationLink(event.verifyUrl, code) : '';
  const [qrUrl, setQrUrl] = useState('');

  useEffect(() => {
    if (!link) {
      setQrUrl('');
      return;
    }
    let cancelled = false;
    toDataURL(link, { margin: 0, width: 256 })
      .then((url) => {
        if (!cancelled) setQrUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [link]);

  return (
    <div className="space-y-4">
    <div
      className="relative w-full overflow-hidden rounded-md border shadow-sm"
      style={{ aspectRatio: '3 / 2', containerType: 'inline-size' }}
    >
      <img
        src={semedArtworkUrl()}
        alt="Modelo de certificado da SEMED de Limoeiro de Anadia"
        className="absolute inset-0 h-full w-full"
      />

      <div
        className="absolute flex flex-col items-center justify-center px-[2%] text-center"
        style={{ left: '14%', right: '14%', top: '41%', height: '11%' }}
      >
        {presentation.showIntro ? (
          <p
            style={{
              color: '#14275E',
              fontFamily: 'Montserrat, sans-serif',
              fontSize: '1.35cqw',
              letterSpacing: '0.04em',
            }}
          >
            Certificamos que
          </p>
        ) : null}
        <p
          className="font-bold leading-tight"
          style={{
            color: '#0B1F5C',
            fontFamily: '"Playfair Display", "Times New Roman", serif',
            fontSize: '2.7cqw',
          }}
        >
          {name}
        </p>
      </div>

      <div
        className="absolute"
        style={{
          left: '7%',
          right: '7%',
          top: '52%',
          height: '14.5%',
          background:
            'linear-gradient(90deg, rgba(244,247,251,0) 0%, #F4F7FB 5%, #F4F7FB 95%, rgba(244,247,251,0) 100%)',
        }}
      />
      <div
        className="absolute flex items-center justify-center overflow-hidden px-[1%] text-center"
        style={{ left: '12%', right: '12%', top: '52.4%', height: '13.5%' }}
      >
        <p
          style={{
            color: '#1F2F5C',
            fontFamily: 'Montserrat, sans-serif',
            fontSize: `${bodyFit.cqw}cqw`,
            lineHeight: 1.45,
          }}
        >
          {bodyText}
        </p>
      </div>

      <div
        className="absolute flex items-center"
        style={{ left: '60.5%', top: '67.4%', width: '10%', height: '6.5%' }}
      >
        <span
          className="whitespace-nowrap font-bold leading-none"
          style={{
            color: '#0B1F5C',
            fontFamily: 'Montserrat, sans-serif',
            fontSize: '1.7cqw',
          }}
        >
          {hoursLabel}
        </span>
      </div>

      <div
        className="absolute flex flex-col items-center gap-0.5 text-center"
        style={{ left: '24%', right: '24%', top: '80.2%' }}
      >
        {event.signerRole ? (
          <p
            className="font-semibold"
            style={{
              color: '#0B1F5C',
              fontFamily: 'Montserrat, sans-serif',
              fontSize: '1.35cqw',
            }}
          >
            {event.signerRole}
          </p>
        ) : null}
        {event.issuedText ? (
          <p
            style={{
              color: '#1F2F5C',
              fontFamily: 'Montserrat, sans-serif',
              fontSize: '1.15cqw',
            }}
          >
            {event.issuedText}
          </p>
        ) : null}
        <p
          style={{
            color: '#1F2F5C',
            fontFamily: 'Montserrat, sans-serif',
            fontSize: '1cqw',
          }}
        >
          Código: {code}
        </p>
      </div>

      {qrUrl ? (
        <img
          src={qrUrl}
          alt="QR Code de validação"
          className="absolute bg-white p-[0.4%]"
          style={{ left: '11%', top: '79%', width: '7.2%' }}
        />
      ) : null}
    </div>
    {bodyFit.overflow ? (
      <p className="text-sm text-amber-700">
        O texto da frente está longo demais para a área disponível. Encurte o texto para não cobrir
        outros campos.
      </p>
    ) : null}
    <SemedLimoeiroCertificateBack event={event} participant={participant} hoursLabel={hoursLabel} />
    </div>
  );
}

function SemedLimoeiroCertificateBack({
  event,
  participant,
  hoursLabel,
}: Props & { hoursLabel: string }) {
  const heading = semedBackHeading(event);
  const name = participant?.name || 'Nome do participante';
  const code = participant?.certificateCode || 'código-pendente';

  return (
    <div
      className="relative w-full overflow-hidden rounded-md border shadow-sm"
      style={{ aspectRatio: '3 / 2', background: '#F4F7FB', containerType: 'inline-size' }}
    >
      <div className="absolute border-[#D4A017]" style={{ inset: '2.2%', borderWidth: '1.5px' }} />
      <div
        className="absolute flex items-center justify-center"
        style={{ left: '2.2%', right: '2.2%', top: '2.2%', height: '11%', background: '#0B1F5C' }}
      >
        <p
          className="font-bold uppercase"
          style={{
            color: '#F5C842',
            fontFamily: 'Montserrat, sans-serif',
            fontSize: '2cqw',
            letterSpacing: '0.06em',
          }}
        >
          Temáticas e cargas horárias
        </p>
      </div>
      <p
        className="absolute text-center font-medium"
        style={{
          left: '8%',
          right: '8%',
          top: '16.5%',
          color: '#14275E',
          fontFamily: 'Montserrat, sans-serif',
          fontSize: '1.35cqw',
        }}
      >
        {heading}
      </p>
      <div className="absolute overflow-hidden" style={{ left: '8%', right: '8%', top: '23%', bottom: '16%' }}>
        <div
          className="flex items-center justify-between border-b font-semibold"
          style={{
            borderColor: '#D4A017',
            color: '#0B1F5C',
            fontFamily: 'Montserrat, sans-serif',
            fontSize: '1.4cqw',
            paddingBottom: '1.2%',
          }}
        >
          <span>Encontro</span>
          <span>Carga horária</span>
        </div>
        <ul>
          {(event.topics || []).map((topic, index) => (
            <li
              key={`${topic.text}-${index}`}
              className="flex items-start justify-between gap-[4%] border-b"
              style={{
                borderColor: '#E4D3A1',
                color: '#1F2F5C',
                fontFamily: 'Montserrat, sans-serif',
                fontSize: '1.35cqw',
                paddingTop: '1.6%',
                paddingBottom: '1.6%',
              }}
            >
              <span>
                {index + 1}. {topic.text}
              </span>
              <span className="shrink-0 font-semibold">{formatFormationHours(Number(topic.hours || 0))} h</span>
            </li>
          ))}
        </ul>
      </div>
      <div
        className="absolute flex items-end justify-between border-t"
        style={{
          left: '8%',
          right: '8%',
          bottom: '6%',
          borderColor: '#D4A017',
          color: '#1F2F5C',
          fontFamily: 'Montserrat, sans-serif',
          fontSize: '1.25cqw',
          paddingTop: '1.5%',
        }}
      >
        <span>
          {name} · {code}
        </span>
        <span className="font-bold" style={{ color: '#0B1F5C' }}>
          Total: {hoursLabel}
        </span>
      </div>
    </div>
  );
}
