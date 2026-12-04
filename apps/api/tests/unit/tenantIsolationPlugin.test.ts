import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import mongoose, { Schema } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { tenantContext } from '../../src/core/context/tenantContext.js';
import { tenantIsolationPlugin } from '../../src/core/plugins/tenantIsolationPlugin.js';
import { createTestMongoServer } from '../helpers/mongoTestServer.js';

interface TestItem {
  tenantId: mongoose.Types.ObjectId;
  title: string;
}

const testItemSchema = new Schema<TestItem>({
  title: { type: String, required: true },
});
testItemSchema.plugin(tenantIsolationPlugin);

const TestItemModel = mongoose.model<TestItem>('TestIsolationItem', testItemSchema);

describe('tenantIsolationPlugin', () => {
  let mongoServer: MongoMemoryServer;
  const tenantA = new mongoose.Types.ObjectId().toString();
  const tenantB = new mongoose.Types.ObjectId().toString();

  beforeAll(async () => {
    mongoServer = await createTestMongoServer();
    await mongoose.connect(mongoServer.getUri());
  });

  afterAll(async () => {
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    await tenantContext.run({ requestId: 'req_clean', allowCrossTenant: true }, async () => {
      await TestItemModel.deleteMany({});
    });
  });

  it('fails closed when querying without a TenantContext', async () => {
    await expect(TestItemModel.find({})).rejects.toThrow(/missing tenant context/i);
  });

  it('auto-injects tenantId on create and isolates find() queries per tenant', async () => {
    await tenantContext.run({ requestId: 'req_a', tenantId: tenantA }, async () => {
      await TestItemModel.create({ title: 'Tenant A Exclusive' });
    });

    await tenantContext.run({ requestId: 'req_b', tenantId: tenantB }, async () => {
      await TestItemModel.create({ title: 'Tenant B Exclusive' });
      const itemsInB = await TestItemModel.find({}).lean();
      expect(itemsInB).toHaveLength(1);
      expect(itemsInB[0]?.title).toBe('Tenant B Exclusive');
    });

    await tenantContext.run({ requestId: 'req_a2', tenantId: tenantA }, async () => {
      const itemsInA = await TestItemModel.find({}).lean();
      expect(itemsInA).toHaveLength(1);
      expect(itemsInA[0]?.title).toBe('Tenant A Exclusive');
    });
  });

  it('blocks cross-tenant filter spoofing and cross-tenant writes', async () => {
    await tenantContext.run({ requestId: 'req_a', tenantId: tenantA }, async () => {
      await expect(
        TestItemModel.find({ tenantId: new mongoose.Types.ObjectId(tenantB) }),
      ).rejects.toThrow(/cross-tenant query filter mismatch/i);

      await expect(
        TestItemModel.create({
          tenantId: new mongoose.Types.ObjectId(tenantB),
          title: 'Spoofed Write',
        }),
      ).rejects.toThrow(/cross-tenant document write blocked/i);
    });
  });

  it('scopes aggregate() pipelines automatically to the active tenant', async () => {
    await tenantContext.run({ requestId: 'req_a', tenantId: tenantA }, async () => {
      await TestItemModel.create({ title: 'Agg A' });
    });
    await tenantContext.run({ requestId: 'req_b', tenantId: tenantB }, async () => {
      await TestItemModel.create({ title: 'Agg B' });
      const agg = await TestItemModel.aggregate([{ $count: 'total' }]);
      expect(agg).toEqual([{ total: 1 }]);
    });
  });
});
