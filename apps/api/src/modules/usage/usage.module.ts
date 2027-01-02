import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UsageCounters } from './domain/usage-counters.js';
import {
  MongoUsageCounters,
  USAGE_COUNTER_MODEL,
  UsageCounterSchema,
} from './infrastructure/mongo-usage-counters.js';

@Module({
  imports: [MongooseModule.forFeature([{ name: USAGE_COUNTER_MODEL, schema: UsageCounterSchema }])],
  providers: [{ provide: UsageCounters, useClass: MongoUsageCounters }],
  exports: [UsageCounters],
})
export class UsageModule {}
