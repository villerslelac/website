import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';

// Target size of the poster
const POSTER_W = 1000;
const POSTER_H = 1414;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));

/**
 * Generates a 1000x1414 JPEG centered on the post's focal point
 * and stores it in the `formats.poster` entry of the featured image file.
 */
async function generatePosterFormat(uid: string, eventId: number) {
  // Reload the entry from the database: the lifecycle event only contains
  // the raw payload sent by the client, not populated relations.
  const post = await strapi.db.query(uid as any).findOne({
    where: { id: eventId },
    populate: ['featuredImage'],
  });

  const file = post?.featuredImage;
  if (!file?.mime?.startsWith('image/')) return;

  // Focal point as relative values between 0 and 1 (defaults to the center)
  const fx = Number(file?.focalPoint?.x ?? 0.5) / 100;
  const fy = Number(file?.focalPoint?.y ?? 0.5) / 100;

  // Skip if the OG image was already generated with this exact focal point
  const existing = file.formats?.poster;
  if (existing?.focal?.x === fx && existing?.focal?.y === fy) return;
  
  const uploadDir = path.join(strapi.dirs.static.public, 'uploads');
  const sourcePath = path.join(uploadDir, `${file.hash}${file.ext}`);

  // .rotate() applies the EXIF orientation before reading the dimensions,
  // otherwise photos taken on a phone could be cropped incorrectly.
  const { data: base, info } = await sharp(sourcePath)
    .rotate()
    .toBuffer({ resolveWithObject: true });

  // Compute the largest crop area with the target aspect ratio
  const target = POSTER_W / POSTER_H;
  let cropW = info.width;
  let cropH = info.height;
  if (info.width / info.height > target) {
    cropW = Math.round(info.height * target); // image is wider than target
  } else {
    cropH = Math.round(info.width / target); // image is taller than target
  }

  // Center the crop area on the focal point, without leaving the image bounds
  const left = clamp(Math.round(fx * info.width - cropW / 2), 0, info.width - cropW);
  const top = clamp(Math.round(fy * info.height - cropH / 2), 0, info.height - cropH);

  const posterBuffer = await sharp(base)
    .extract({ left, top, width: cropW, height: cropH })
    .resize(POSTER_W, POSTER_H)
    .flatten({ background: '#ffffff' }) // replace transparency with white
    .jpeg({ quality: 100 })
    .toBuffer();

  const posterHash = `poster_${file.hash}`;
  await fs.writeFile(path.join(uploadDir, `${posterHash}.jpg`), posterBuffer);

  // Register the new format on the upload file entry
  await strapi.db.query('plugin::upload.file').update({
    where: { id: file.id },
    data: {
      formats: {
        ...(file.formats ?? {}),
        poster: {
          name: `poster_${file.name}`,
          hash: posterHash,
          ext: '.jpg',
          mime: 'image/jpeg',
          width: POSTER_W,
          height: POSTER_H,
          size: Math.round((posterBuffer.length / 1024) * 100) / 100, // in KB
          url: `/uploads/${posterHash}.jpg`,
          // Custom key: lets us detect later whether regeneration is needed
          focal: { x: fx, y: fy },
        },
      },
    },
  });
  strapi.log.info(`Poster generated (${posterHash}.jpg)`);
}

// Wrapper so that a failure never blocks saving the event
async function safeGenerate(event: any) {
  try {
    await generatePosterFormat(event.model.uid, event.result.id);
  } catch (err) {
    strapi.log.error('Failed to generate the poster', err);
  }
}

export default {
  afterCreate: safeGenerate,
  afterUpdate: safeGenerate,
};
