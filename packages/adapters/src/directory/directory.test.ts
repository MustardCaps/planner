import { directoryContract } from '../../contracts/directory.contract.js';
import { manualDirectory } from './index.js';

directoryContract('manual', manualDirectory);
