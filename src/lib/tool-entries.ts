// SPDX-License-Identifier: AGPL-3.0-or-later
// The full tool catalogue, assembled from the group files so no single file grows unbounded.

import { coreTools } from './tool-entries-core';
import { convertTools } from './tool-entries-convert';
import { editTools } from './tool-entries-edit';
import { secureTools } from './tool-entries-secure';
import { imageTools } from './tool-entries-images';
import { codeTools } from './tool-entries-codes';
import { officeTools } from './tool-entries-office';
import { audioTools } from './tool-entries-media';
import { everydayTools, textTools } from './tool-entries-text';
import type { ToolEntry } from './tools';

export const tools: ToolEntry[] = [
  ...coreTools,
  ...editTools,
  ...secureTools,
  ...convertTools,
  ...textTools,
  ...imageTools,
  ...audioTools,
  ...everydayTools,
  ...codeTools,
  ...officeTools,
];
