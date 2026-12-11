import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function connectContactForm(dir) {
  const page = join(dir, 'app/contact/page.tsx');
  let source = await readFile(page, 'utf8');
  const changes = [
    ['import Link from "next/link";', 'import Link from "next/link";\nimport { InquiryForm } from "./InquiryForm";'],
    ['const handleSubmit = (e: React.FormEvent) => {\n    e.preventDefault();', 'const handleAccepted = () => {'],
    ['<form onSubmit={handleSubmit} className="space-y-5">', '<InquiryForm draft={formState} onAccepted={handleAccepted}>'],
    ['</form>', '</InquiryForm>'],
  ];
  for (const [before, after] of changes) {
    if (source.split(before).length !== 2) throw new Error('Review the contact form transformation: ' + before);
    source = source.replace(before, after);
  }
  await copyFile(new URL('./templates/InquiryForm.tsx', import.meta.url), join(dir, 'app/contact/InquiryForm.tsx'));
  await writeFile(page, source);
}
