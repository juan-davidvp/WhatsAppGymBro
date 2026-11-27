import type { LocalDate, RoutineDay } from '@gymbro/domain';
import type { Db, ObjectId } from 'mongodb';
import type { RoutinesRepository, StoredRoutine } from '../../ports/repositories.js';
import { insertIfAbsent } from './repositories.js';

/**
 * `training_routines` (SPEC-010 §8.3, T-112): cada edición de la rutina propia es una
 * versión nueva; la anterior queda con `replacedAt` (RN-RUT-003). Una semana usa la
 * última versión que aplica desde su lunes (RN-RUT-001, RN-RUT-011).
 */

interface TrainingRoutineDocument {
  _id?: ObjectId;
  userId: string;
  version: number;
  /** Lunes local, `AAAA-MM-DD`: se compara como texto. */
  activeFrom: LocalDate;
  days: RoutineDay[];
  createdAt: Date;
  replacedAt: Date | null;
}

/** Dos guardados a la vez pueden pedir la misma versión; el índice único decide y se reintenta. */
const MAX_SAVE_ATTEMPTS = 3;

function toStored(doc: TrainingRoutineDocument): StoredRoutine {
  return {
    version: doc.version,
    activeFrom: doc.activeFrom,
    routine: { days: doc.days },
    createdAt: doc.createdAt,
    replacedAt: doc.replacedAt,
  };
}

export function routinesRepository(db: Db): RoutinesRepository {
  const routines = db.collection<TrainingRoutineDocument>('training_routines');

  return {
    async save(userId, routine, activeFrom, now) {
      for (let attempt = 0; attempt < MAX_SAVE_ATTEMPTS; attempt++) {
        const last = await routines.findOne({ userId }, { sort: { version: -1 } });
        const doc: TrainingRoutineDocument = {
          userId,
          version: (last?.version ?? 0) + 1,
          activeFrom,
          days: [...routine.days],
          createdAt: now,
          replacedAt: null,
        };
        const { inserted } = await insertIfAbsent(() => routines.insertOne({ ...doc }));
        if (!inserted) continue;
        await routines.updateMany(
          { userId, version: { $lt: doc.version }, replacedAt: null },
          { $set: { replacedAt: now } },
        );
        return toStored(doc);
      }
      throw new Error('No se pudo guardar la rutina: otra versión se guardó al mismo tiempo');
    },

    async activeFor(userId, weekStart) {
      const doc = await routines.findOne(
        { userId, activeFrom: { $lte: weekStart } },
        { sort: { activeFrom: -1, version: -1 } },
      );
      return doc ? toStored(doc) : null;
    },
  };
}
