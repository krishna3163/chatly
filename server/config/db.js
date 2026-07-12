import mongoose from 'mongoose';

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/chatly');
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`Error connecting to MongoDB: ${error.message}`);
    console.error(`Please make sure MongoDB is running locally or specify MONGODB_URI in your .env file.`);
    // Don't crash the server during development if MongoDB isn't running immediately
    // but log errors.
  }
};

export default connectDB;
