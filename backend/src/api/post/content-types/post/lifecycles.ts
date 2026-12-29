import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';

// Target size of the Open Graph image
const OG_W = 1200;
const OG_H = 630;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));

/**
 * Generates a 1200x630 JPEG centered on the post's focal point
 * and stores it in the `formats.og_image` entry of the featured image file.
 */
async function generateOgFormat(uid: string, postId: number) {
  // Reload the entry from the database: the lifecycle event only contains
  // the raw payload sent by the client, not populated relations.
  const post = await strapi.db.query(uid as any).findOne({
    where: { id: postId },
    populate: ['featuredImage'],
  });

  const file = post?.featuredImage;
  if (!file?.mime?.startsWith('image/')) return;

  // Focal point as relative values between 0 and 1 (defaults to the center)
  const fx = Number(file?.focalPoint?.x ?? 0.5) / 100;
  const fy = Number(file?.focalPoint?.y ?? 0.5) / 100;

  // Skip if the OG image was already generated with this exact focal point
  const existing = file.formats?.og_image;
  if (existing?.focal?.x === fx && existing?.focal?.y === fy) return;
  
  const uploadDir = path.join(strapi.dirs.static.public, 'uploads');
  const sourcePath = path.join(uploadDir, `${file.hash}${file.ext}`);

  // .rotate() applies the EXIF orientation before reading the dimensions,
  // otherwise photos taken on a phone could be cropped incorrectly.
  const { data: base, info } = await sharp(sourcePath)
    .rotate()
    .toBuffer({ resolveWithObject: true });

  // Compute the largest crop area with the target aspect ratio
  const target = OG_W / OG_H;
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

  const ogBuffer = await sharp(base)
    .extract({ left, top, width: cropW, height: cropH })
    .resize(OG_W, OG_H)
    .flatten({ background: '#ffffff' }) // replace transparency with white
    .jpeg({ quality: 100 })
    .toBuffer();

  const ogHash = `og_${file.hash}`;
  await fs.writeFile(path.join(uploadDir, `${ogHash}.jpg`), ogBuffer);

  // Register the new format on the upload file entry
  await strapi.db.query('plugin::upload.file').update({
    where: { id: file.id },
    data: {
      formats: {
        ...(file.formats ?? {}),
        og_image: {
          name: `og_${file.name}`,
          hash: ogHash,
          ext: '.jpg',
          mime: 'image/jpeg',
          width: OG_W,
          height: OG_H,
          size: Math.round((ogBuffer.length / 1024) * 100) / 100, // in KB
          url: `/uploads/${ogHash}.jpg`,
          // Custom key: lets us detect later whether regeneration is needed
          focal: { x: fx, y: fy },
        },
      },
    },
  });
  strapi.log.info(`OG generated (${ogHash}.jpg)`);
}

// Wrapper so that a failure never blocks saving the post
async function safeGenerate(event: any) {
  try {
    await generateOgFormat(event.model.uid, event.result.id);
  } catch (err) {
    strapi.log.error('Failed to generate OG image', err);
  }
}

export default {
  afterCreate: safeGenerate,
  afterUpdate: safeGenerate,
};
