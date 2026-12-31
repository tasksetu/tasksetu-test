import multer from 'multer';
import path from 'path';
import fs from 'fs';
import sharp from 'sharp';
import * as r2Storage from '../services/r2Storage.js';
import { StoredFile, FileSourceType, FileStatus } from '../modals/storedFileModal.js';
import {
  uploadSingleManagedFile,
  handleStorageUploadError,
} from '../services/storageUploadPipeline.js';
import { softDeleteStoredFile } from '../services/storageRecycleBinService.js';

// Parse into memory; storageUploadPipeline validates dynamic file size, format, and user quota.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 100 * 1024 * 1024, // Safety ceiling; configurable limit enforced in pipeline
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only .jpg, .jpeg, .png, and .webp files are allowed'), false);
    }
  },
});

export const uploadProfileImage = upload.single('profileImage');

// Process uploaded image (resize, optimize, validate quota & upload through managed storage)
export const processProfileImage = async (req, res, next) => {
  if (!req.file) {
    return next();
  }

  try {
    const targetUserId = req.user?.id || req.user?._id || req.params?.id;
    const buffer = req.file.buffer;

    const processedBuffer = await sharp(buffer)
      .resize(300, 300, {
        fit: 'cover',
        position: 'center',
      })
      .jpeg({ quality: 80 })
      .toBuffer();

    const baseName = path.basename(req.file.originalname || 'profile', path.extname(req.file.originalname || ''));
    const processedName = `${baseName || 'profile'}.jpg`;

    if (targetUserId) {
      const { storedFile } = await uploadSingleManagedFile({
        userId: targetUserId,
        organizationId: req.user?.organizationId || null,
        buffer: processedBuffer,
        originalName: processedName,
        mimeType: 'image/jpeg',
        sizeBytes: processedBuffer.length,
        sourceType: FileSourceType.PROFILE_IMAGE,
        scope: 'profile',
        originalLocation: 'profile-image',
        allowedMimes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
        req,
      });

      req.file.filename = storedFile.storedFilename;
      req.file.path = storedFile.storageKey;
      req.file.size = storedFile.sizeBytes;
      req.file.storedFileId = storedFile._id;
      req.file.managedProfileUrl = `/uploads/${storedFile.storageKey}`;
      return next();
    }

    // Fallback when no userId context exists
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    req.file.filename = `processed-profile-${uniqueSuffix}.jpg`;
    if (r2Storage.isR2Enabled()) {
      const key = `profile-pics/${req.file.filename}`;
      await r2Storage.uploadToR2(processedBuffer, key, 'image/jpeg');
      req.file.path = key;
      req.file.managedProfileUrl = `/uploads/${key}`;
    } else {
      const uploadsDir = path.join(process.cwd(), 'uploads', 'profile-pics');
      fs.mkdirSync(uploadsDir, { recursive: true });
      const outputPath = path.join(uploadsDir, req.file.filename);
      fs.writeFileSync(outputPath, processedBuffer);
      req.file.path = outputPath;
      req.file.managedProfileUrl = `/uploads/profile-pics/${req.file.filename}`;
    }
    next();
  } catch (error) {
    console.error('Image processing error:', error);
    if (handleStorageUploadError(res, error)) {
      return;
    }
    res.status(500).json({ message: 'Error processing image' });
  }
};

// Move old profile image to Recycle Bin / clean up legacy file
export const deleteOldProfileImage = async (imagePath, actorUserId = null) => {
  if (!imagePath) return;

  try {
    const key = r2Storage.getR2KeyFromPathOrUrl(imagePath);
    if (key) {
      const existingStored = await StoredFile.findOne({
        storageKey: key,
        status: FileStatus.ACTIVE,
      });
      if (existingStored) {
        await softDeleteStoredFile({
          storedFile: existingStored,
          actorUserId: actorUserId || existingStored.userId,
          reason: 'Replaced profile image',
        });
        return;
      }
    }

    if (r2Storage.isR2Enabled() && key) {
      await r2Storage.deleteFromR2(key).catch((err) => {
        console.error(`[deleteOldProfileImage] Failed to delete file ${key} from R2:`, err.message);
      });
    }

    if (imagePath.includes('/uploads/profile-pics/')) {
      const fullPath = path.join(process.cwd(), imagePath);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    }
  } catch (error) {
    console.error('Error deleting old profile image:', error);
  }
};
