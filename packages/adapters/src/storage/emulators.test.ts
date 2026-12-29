import { randomUUID } from 'node:crypto';
import * as s3sdk from '@aws-sdk/client-s3';
import { BlobServiceClient } from '@azure/storage-blob';
import { describe } from 'vitest';
import { storageContract } from '../../contracts/storage.contract.js';
import { artifactoryStorage } from './artifactory.js';
import { azureBlobBackend } from './azureBlob.js';
import { BlobStorage } from './blob.js';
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

// Artifactory has no emulator: point this at a real generic repository you may write to. Each run
// uses a new folder (planner-test-<random>) and leaves it there; delete it afterwards.
describe.skipIf(!env.PLANNER_TEST_ARTIFACTORY_URL)('artifactory (real instance)', () => {
  const run = `planner-test-${id()}`;
  let n = 0;
  storageContract('artifactory (real instance)', () =>
    artifactoryStorage({
      url: env.PLANNER_TEST_ARTIFACTORY_URL,
      repo: env.PLANNER_TEST_ARTIFACTORY_REPO,
      folder: `${run}/${(n += 1)}`,
      tokenEnv: 'PLANNER_TEST_ARTIFACTORY_TOKEN',
    }),
  );
});
