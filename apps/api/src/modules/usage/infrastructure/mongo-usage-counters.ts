import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Schema, type Model } from 'mongoose';
import { UsageCounters } from '../domain/usage-counters.js';

export const USAGE_COUNTER_MODEL = 'UsageCounter';

interface UsageCounterDocument {
  _id: string;
  total: number;
  expiresAt: Date;
}

export const UsageCounterSchema = new Schema<UsageCounterDocument>(
  {
    _id: { type: String, required: true },
    total: { type: Number, required: true },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { collection: 'usage_counters', versionKey: false },
);

@Injectable()
export class MongoUsageCounters extends UsageCounters {
  constructor(
    @InjectModel(USAGE_COUNTER_MODEL) private readonly model: Model<UsageCounterDocument>,
  ) {
    super();
  }

  async add(key: string, amount: number, expiresAt: Date): Promise<number> {
    const counter = await this.model
      .findOneAndUpdate(
        { _id: key },
        { $inc: { total: amount }, $setOnInsert: { expiresAt } },
        { upsert: true, returnDocument: 'after' },
      )
      .lean()
      .orFail();
    return counter.total;
  }
}
