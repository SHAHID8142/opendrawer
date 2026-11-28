// SPDX-License-Identifier: AGPL-3.0-or-later
// The result card for sign-pdf, with the mandatory not-a-certified-signature warning.
import { ResultPreviewButton } from '../../components/ResultPreviewButton';

interface Props {
  bytes: Uint8Array;
  fileBase: string;
  onSave: () => void;
}

export function SignResultCard({ bytes, fileBase, onSave }: Props) {
  return (
    <section className="card stack" aria-labelledby="sign-result-heading">
      <h2 id="sign-result-heading">Your signed PDF</h2>
      <p className="note note--danger">
        This is <strong>not</strong> a certified electronic signature. It proves nothing about
        who signed, and it does not detect later changes. Digital signatures already in the
        file stop being valid.
      </p>
      <p>
        <button type="button" className="btn btn--primary" onClick={onSave}>
          Download the PDF
        </button>
      </p>
      <ResultPreviewButton bytes={bytes} filename={`${fileBase}-signed.pdf`} />
      <p className="muted">The signature is part of the pages and cannot be removed by this app.</p>
    </section>
  );
}
