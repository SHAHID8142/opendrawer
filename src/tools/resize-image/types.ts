// SPDX-License-Identifier: AGPL-3.0-or-later
// Shared result shapes for the resize-image UI and result list.

export interface ResizedFile {
  name: string;
  sourceName: string;
  blob: Blob;
  width: number;
  height: number;
}

export interface Failure {
  name: string;
  message: string;
}
