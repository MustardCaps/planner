import { randomUUID } from 'node:crypto';
import * as s3sdk from '@aws-sdk/client-s3';
import { BlobServiceClient } from '@azure/storage-blob';
import pg from 'pg';
import { afterAll, describe } from 'vitest';
import { storageContract } from '../../contracts/storage.contract.js';
import { azureBlobBackend } from './azureBlob.js';
import { BlobStorage } from './blob.js';
import { PostgresStorage } from './postgres.js';
import { s3Backend } from './s3.js';

// The same contract, against the real services' emulators. Skipped unless the variables are set
// (see dev/emulators.yml). These have not been run in CI; run them when changing an adapter.
const env = process.env;
const id = () => randomUUID().slice(0, 8);

describe.skipIf(!env.PLANNER_TEST_AZURE_CONNECTION_STRING)('azure-blob on Azurite', () => {
  storageContract('azure-blob (Azurite)', async () => {
    const container = BlobServiceClient.fromConnectionString(
      env.PLANNER_TEST_AZURE_CONNECTION_STRING!,
    ).getContainerClient(`planner-test-${id()}`);
    await container.createIfNotExists();
    return new BlobStorage(azureBlobBackend(container));
  });
});

describe.skipIf(!env.PLANNER_TEST_S3_ENDPOINT)('s3 on MinIO', () => {
  const client = new s3sdk.S3Client({
    region: 'us-east-1',
    endpoint: env.PLANNER_TEST_S3_ENDPOINT,
    forcePathStyle: true,
    credentials: {
      accessKeyId: env.PLANNER_TEST_S3_ACCESS_KEY ?? '',
      secretAccessKey: env.PLANNER_TEST_S3_SECRET_KEY ?? '',
    },
  });
  storageContract(
    's3 (MinIO)',
    () => new BlobStorage(s3Backend(client, s3sdk, env.PLANNER_TEST_S3_BUCKET!, `t-${id()}/`)),
  );
});

describe.skipIf(!env.PLANNER_TEST_POSTGRES_URL)('postgres', () => {
  const pool = new pg.Pool({ connectionString: env.PLANNER_TEST_POSTGRES_URL });
  const tables: string[] = [];
  afterAll(async () => {
    for (const t of tables) await pool.query(`DROP TABLE IF EXISTS ${t}`);
    await pool.end();
  });
  storageContract('postgres', () => {
    const table = `planner_t_${id()}`;
    tables.push(table);
    return new PostgresStorage(pool, { table, updatedBy: 'test', createTable: true });
  });
});
