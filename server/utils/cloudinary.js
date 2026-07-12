import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Configure Cloudinary if config is present
const hasCloudinary = process.env.CLOUDINARY_CLOUD_NAME && 
                      process.env.CLOUDINARY_API_KEY && 
                      process.env.CLOUDINARY_API_SECRET;

if (hasCloudinary) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
}

/**
 * Uploads a file (base64 string or local file path) to Cloudinary or saves it locally.
 * Returns the URL of the uploaded asset.
 */
export const uploadAsset = async (fileStr, folder = 'chatly') => {
  if (hasCloudinary) {
    try {
      const res = await cloudinary.uploader.upload(fileStr, {
        folder: folder,
        resource_type: 'auto',
      });
      return res.secure_url;
    } catch (error) {
      console.error('Cloudinary upload failed, falling back to local storage:', error);
    }
  }

  // Fallback: Local file saving
  try {
    // If fileStr is base64, parse it
    if (fileStr.startsWith('data:')) {
      const matches = fileStr.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      if (!matches || matches.length !== 3) {
        throw new Error('Invalid base64 string');
      }
      
      const type = matches[1];
      const buffer = Buffer.from(matches[2], 'base64');
      const extension = type.split('/')[1] || 'png';
      const fileName = `${folder}_${Date.now()}_${Math.round(Math.random() * 1e9)}.${extension}`;
      
      const uploadDir = path.join(__dirname, '..', 'public', 'uploads');
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }
      
      const filePath = path.join(uploadDir, fileName);
      fs.writeFileSync(filePath, buffer);
      
      // Return absolute local URL relative to server port
      const serverUrl = process.env.SERVER_URL || `http://localhost:${process.env.PORT || 5000}`;
      return `${serverUrl}/uploads/${fileName}`;
    }

    // If it's already a URL, return it
    if (fileStr.startsWith('http://') || fileStr.startsWith('https://')) {
      return fileStr;
    }
    
    return fileStr;
  } catch (error) {
    console.error('Local upload fallback failed:', error);
    return '';
  }
};
