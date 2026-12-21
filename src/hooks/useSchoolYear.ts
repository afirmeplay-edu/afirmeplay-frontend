import { useCallback, useEffect, useState } from "react";
import {
  SCHOOL_YEAR_CHANGED_EVENT,
  currentSchoolYear,
  getSelectedSchoolYear,
  setSelectedSchoolYear,
} from "@/lib/applicationCycle";

export function useSchoolYear(): [number, (year: number) => void] {
  const [year, setYear] = useState(() => getSelectedSchoolYear() || currentSchoolYear());

  useEffect(() => {
    const sync = () => setYear(getSelectedSchoolYear());
    window.addEventListener(SCHOOL_YEAR_CHANGED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SCHOOL_YEAR_CHANGED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const update = useCallback((next: number) => {
    setSelectedSchoolYear(next);
    setYear(next);
  }, []);

  return [year, update];
}
