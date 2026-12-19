import { expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

export const password = 'correct-horse-battery';
export const newEmail = () => `e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

export const signUp = async (page, email = newEmail()) => {
  await page.goto('/signup');
  await page.getByPlaceholder('Enter first name').fill('Asha');
  await page.getByPlaceholder('Enter email').fill(email);
  await page.getByPlaceholder('Enter password').fill(password);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Sign Up' }).click();
  await expect(page).toHaveURL(/\/complete-profile$/);
  return email;
};

// Reads the fake inbox that docker-compose.yml runs.
export const linkSentTo = async (request, email, subject) => {
  let id;
  await expect(async () => {
    const query = encodeURIComponent(`to:${email} subject:"${subject}"`);
    const res = await request.get(`http://localhost:8025/api/v1/search?query=${query}`);
    id = (await res.json()).messages[0]?.ID;
    expect(id).toBeTruthy();
  }).toPass({ timeout: 10_000 });
  const { Text } = await (await request.get(`http://localhost:8025/api/v1/message/${id}`)).json();
  return /http:\S+#token=\S+/.exec(Text)[0];
};

/** Fails on WCAG 2.1 A and AA problems that axe can detect. */
export const expectAccessible = async (page) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const summary = violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 120)).join(' | ')}`);
  expect(summary).toEqual([]);
};

/** A photo-like PNG made in the browser, big enough to be compressed. */
export const photo = async (page, name) => {
  const base64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 3000;
    canvas.height = 2000;
    const context = canvas.getContext('2d');
    // Grain like a real camera's, which PNG can't compress and JPEG can.
    const image = context.createImageData(3000, 2000);
    for (let i = 0; i < image.data.length; i += 4) {
      const shade = 190 + Math.random() * 12;
      image.data.set([shade, shade, shade, 255], i);
    }
    context.putImageData(image, 0, 0);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  return { name, mimeType: 'image/png', buffer: Buffer.from(base64, 'base64') };
};
/** A one-page PDF with `text` on it. */
export const pdf = (name, text = 'Test') => ({
  name,
  mimeType: 'application/pdf',
  buffer: Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]/Resources<</Font<</F1 4 0 R>>>>/Contents 5 0 R>>endobj\n4 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\n5 0 obj<</Length ${`BT /F1 12 Tf 10 100 Td (${text}) Tj ET`.length}>>\nstream\nBT /F1 12 Tf 10 100 Td (${text}) Tj ET\nendstream endobj\ntrailer<</Root 1 0 R>>\n% ${name} ${Math.random()}`),
});
