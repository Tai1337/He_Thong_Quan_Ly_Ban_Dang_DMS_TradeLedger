import {
  getAdminUploadSignature,
  getRegistrationUploadSignature,
  uploadAdminMediaViaApi,
  uploadRegistrationPhotoViaApi,
} from '../services/api';

const CLOUD_NAME = (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
const UPLOAD_PRESET = (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();
const UPLOAD_FOLDER = (import.meta.env.VITE_CLOUDINARY_FOLDER || 'dms-tradeledger').trim();

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB (khớp giới hạn Cloudinary Free Tier)

/**
 * Tối ưu URL ảnh Cloudinary (hỗ trợ cả URL đầy đủ res.cloudinary.com và public_id).
 * Nếu là URL thông thường khác, giữ nguyên không làm hỏng ảnh.
 */
export function getCloudinaryImageUrl(src, options = {}) {
  if (!src || typeof src !== 'string') return null;
  const trimmed = src.trim();
  if (!trimmed) return null;

  const { width, height, crop = 'fill', quality = 'auto', format = 'auto' } = options;
  const transforms = [`f_${format}`, `q_${quality}`];
  if (width) transforms.push(`w_${width}`);
  if (height) transforms.push(`h_${height}`);
  if (width || height) transforms.push(`c_${crop}`);
  const transformStr = transforms.join(',');

  if (trimmed.includes('res.cloudinary.com') && trimmed.includes('/image/upload/')) {
    if (trimmed.includes('/image/upload/f_') || trimmed.includes('/image/upload/w_')) {
      return trimmed;
    }
    return trimmed.replace('/image/upload/', `/image/upload/${transformStr}/`);
  }

  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/') || trimmed.startsWith('data:')) {
    return trimmed;
  }

  if (CLOUD_NAME) {
    return `https://res.cloudinary.com/${CLOUD_NAME}/image/upload/${transformStr}/${trimmed}`;
  }

  return trimmed;
}

export function isDirectCloudinaryUploadReady() {
  return Boolean(CLOUD_NAME && UPLOAD_PRESET);
}

function validateImageFile(file) {
  if (!file) throw new Error('Vui lòng chọn tệp ảnh');
  const isImageMime = Boolean(file.type && file.type.startsWith('image/'));
  const isImageExt = /\.(jpe?g|png|webp|gif|avif|bmp|svg|jfif)$/i.test(file.name || '');
  if (!isImageMime && !isImageExt) {
    throw new Error('Tệp được chọn không phải ảnh hợp lệ (hỗ trợ JPG, PNG, WEBP, AVIF, GIF)');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Dung lượng ảnh tối đa 10MB');
  }
}

export function fileToDataUri(file) {
  return new Promise((resolve, reject) => {
    try {
      validateImageFile(file);
    } catch (err) {
      reject(err);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh'));
    reader.readAsDataURL(file);
  });
}

/**
 * Tải ảnh lên Cloudinary tối ưu (không bị giới hạn JSON body của Express, hỗ trợ tới 10MB & mọi định dạng ảnh):
 * 1. Nếu có VITE_CLOUDINARY_CLOUD_NAME + VITE_CLOUDINARY_UPLOAD_PRESET -> upload thẳng Unsigned Preset.
 * 2. Mặc định: xin chữ ký SHA-1 từ Backend (/api/media/*-signature) rồi upload binary thẳng lên Cloudinary CDN.
 * 3. Fallback: gửi Data URI qua Backend API nếu cần.
 */
export async function uploadImageToCloudinary(
  file,
  { mode = 'admin', folder = 'storefront' } = {},
) {
  validateImageFile(file);

  // Cách 1: Unsigned direct upload (nếu người dùng tự cấu hình preset ở frontend/.env)
  if (CLOUD_NAME && UPLOAD_PRESET) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', UPLOAD_PRESET);
    formData.append('folder', `${UPLOAD_FOLDER}/${folder}`);

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
      { method: 'POST', body: formData },
    );
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data?.secure_url) {
      throw new Error(data?.error?.message || 'Tải ảnh lên Cloudinary thất bại');
    }
    return {
      url: data.url,
      secureUrl: data.secure_url,
      publicId: data.public_id,
    };
  }

  // Cách 2 (Chính): Signed Direct Upload bằng chữ ký từ Backend (upload file nhị phân trực tiếp, cực nhanh, không phình base64)
  try {
    const sigRes =
      mode === 'registration'
        ? await getRegistrationUploadSignature()
        : await getAdminUploadSignature(folder);
    const sig = sigRes?.data;

    if (sig?.cloudName && sig?.apiKey && sig?.signature && sig?.timestamp) {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('api_key', sig.apiKey);
      formData.append('timestamp', String(sig.timestamp));
      formData.append('folder', sig.folder);
      formData.append('signature', sig.signature);

      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`,
        { method: 'POST', body: formData },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.secure_url) {
        throw new Error(data?.error?.message || 'Cloudinary từ chối tệp ảnh này');
      }
      return {
        url: data.url,
        secureUrl: data.secure_url,
        publicId: data.public_id,
      };
    }
  } catch (err) {
    // Nếu lỗi do phân quyền (401/403) hoặc Cloudinary báo lỗi cụ thể -> ném thẳng lỗi rõ ràng ra UI
    if (err?.message && !/Failed to fetch/i.test(err.message)) {
      throw err;
    }
  }

  // Cách 3 (Fallback): gửi qua Backend API
  const dataUri = await fileToDataUri(file);
  const res =
    mode === 'registration'
      ? await uploadRegistrationPhotoViaApi(dataUri)
      : await uploadAdminMediaViaApi(dataUri, folder);
  return res.data;
}
