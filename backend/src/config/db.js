import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';
import { env } from './env.js';

// Mongoose reconnects by itself; this makes it visible.
for (const event of ['disconnected', 'reconnected']) {
    mongoose.connection.on(event, () => logger.warn(`MongoDB ${event}`));
}

const connectDB = async () => {
    try {
        const conn = await mongoose.connect(env.MONGO_URI);
        console.log(`MongoDB Connected: ${conn.connection.host}`);
        console.log(`Database Name: ${conn.connection.name}`);
    } catch (error) {
        // Not the message: it can contain the address of the database.
        console.error(`Could not connect to MongoDB: ${error.name}${error.code ? ` (${error.code})` : ''}. Check MONGO_URI, and that the cluster is running and allows this server.`);
        process.exit(1);
    }
};

export default connectDB;
