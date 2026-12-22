import { Router } from 'express';
import type Database from 'better-sqlite3';
import { anoSchema } from '../schemas';
import { montarRateio } from '../services/rateio';

export function rateioRouter(db: Database.Database) {
  const r = Router();
  r.get('/', (req, res) => {
    res.json(montarRateio(db, anoSchema.parse(req.query).ano));
  });
  return r;
}
