import { useEffect, useState } from 'react';
import { listDoctors } from '../services/doctorsService';

/** The user's doctors, for pickers. Empty if they can't be loaded: choosing one is optional. */
export const useDoctors = () => {
  const [doctors, setDoctors] = useState([]);
  useEffect(() => {
    let cancelled = false;
    listDoctors()
      .then((list) => !cancelled && setDoctors(list))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  return doctors;
};
