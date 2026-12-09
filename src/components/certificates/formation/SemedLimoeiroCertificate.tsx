import { useEffect, useState } from 'react';
import { toDataURL } from 'qrcode';
import type { FormationCertificateEvent, FormationParticipant } from '@/types/formation-certificates';
import {
  formatFormationHours,
  resolveFormationPresentation,
  semedArtworkUrl,
  semedBodyText,
} from './semedLimoeiroDesign';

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

export function SemedLimoeiroCertificate({ event, participant }: Props) {
  const presentation = resolveFormationPresentation(event);
  const hours = (event.topics || []).reduce((sum, topic) => sum + Number(topic.hours || 0), 0);
  const name = participant?.name || 'Nome do participante';
  const code = participant?.certificateCode || 'código-pendente';
  const hoursLabel = `${formatFormationHours(hours)} horas`;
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
            fontSize: '1.55cqw',
            lineHeight: 1.45,
          }}
        >
          {semedBodyText(event.trainer, event.year)}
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
  );
}
