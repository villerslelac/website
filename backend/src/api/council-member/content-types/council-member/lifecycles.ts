import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';

// Target size of the picture
const CM_W = 512;
const CM_H = 656;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));

/**
 * Generates a 656x512 JPEG centered on the picture's focal point
 * and stores it in the `formats.councilMember` entry of the featured image file.
 */
async function generateCouncilMemberPictureFormat(uid: string, councilMemberId: number) {
  // Reload the entry from the database: the lifecycle event only contains
  // the raw payload sent by the client, not populated relations.
  const cmProfilePicture = await strapi.db.query(uid as any).findOne({
    where: { id: councilMemberId },
    populate: ['profilePicture'],
  });

  const file = cmProfilePicture?.profilePicture;
  if (!file?.mime?.startsWith('image/')) return;

  // Focal point as relative values between 0 and 1 (defaults to the center)
  const fx = Number(file?.focalPoint?.x ?? 0.5) / 100;
  const fy = Number(file?.focalPoint?.y ?? 0.5) / 100;

  // Skip if the OG image was already generated with this exact focal point
  const existing = file.formats?.profilePicture;
  if (existing?.focal?.x === fx && existing?.focal?.y === fy) return;
  
  const uploadDir = path.join(strapi.dirs.static.public, 'uploads');
  const sourcePath = path.join(uploadDir, `${file.hash}${file.ext}`);

  // .rotate() applies the EXIF orientation before reading the dimensions,
  // otherwise photos taken on a phone could be cropped incorrectly.
  const { data: base, info } = await sharp(sourcePath)
    .rotate()
    .toBuffer({ resolveWithObject: true });

  // Compute the largest crop area with the target aspect ratio
  const target = CM_W / CM_H;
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

  const pictureBuffer = await sharp(base)
    .extract({ left, top, width: cropW, height: cropH })
    .resize(CM_W, CM_H)
    .flatten({ background: '#ffffff' }) // replace transparency with white
    .jpeg({ quality: 100 })
    .toBuffer();

  const pictureHash = `profile_${file.hash}`;
  await fs.writeFile(path.join(uploadDir, `${pictureHash}.jpg`), pictureBuffer);

  // Register the new format on the upload file entry
  await strapi.db.query('plugin::upload.file').update({
    where: { id: file.id },
    data: {
      formats: {
        ...(file.formats ?? {}),
        profilePicture: {
          name: `profile_${file.name}`,
          hash: pictureHash,
          ext: '.jpg',
          mime: 'image/jpeg',
          width: CM_W,
          height: CM_H,
          size: Math.round((pictureBuffer.length / 1024) * 100) / 100, // in KB
          url: `/uploads/${pictureHash}.jpg`,
          // Custom key: lets us detect later whether regeneration is needed
          focal: { x: fx, y: fy },
        },
      },
    },
  });
  strapi.log.info(`Council member profile picture generated (${pictureHash}.jpg)`);
}

// Wrapper so that a failure never blocks saving the council member
async function safeGenerate(councilMember: any) {
  try {
    await generateCouncilMemberPictureFormat(councilMember.model.uid, councilMember.result.id);
  } catch (err) {
    strapi.log.error('Failed to generate the council member profile picture', err);
  }
}

export default {
  afterCreate: safeGenerate,
  afterUpdate: safeGenerate,
};
