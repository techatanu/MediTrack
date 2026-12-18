import * as doctors from '../repositories/doctors.js';
import HttpError from '../utils/httpError.js';
import definedOnly from '../utils/definedOnly.js';

const notFound = () => new HttpError(404, 'Doctor not found');

export const createDoctor = async (req, res) => {
  const doctor = await doctors.create(req.user, req.valid.body);
  res.status(201).json({ data: doctor });
};

export const getDoctors = async (req, res) => {
  res.json({ data: await doctors.list(req.user) });
};

export const updateDoctor = async (req, res) => {
  const doctor = await doctors.update(req.user, req.valid.params.id, definedOnly(req.valid.body));
  if (!doctor) throw notFound();

  res.json({ data: doctor });
};

export const deleteDoctor = async (req, res) => {
  if (!(await doctors.remove(req.user, req.valid.params.id))) throw notFound();

  res.status(204).end();
};
