import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ChatModule, ChatMongooseModule } from '@enfin/chat-server';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    // Use the SDK's own MongooseModule so only one mongoose instance (v7) is loaded.
    // Do NOT import @nestjs/mongoose here — it would pull mongoose@8 and cause a BSON conflict.
    ChatMongooseModule.forRoot(
      process.env.MONGO_URI || 'mongodb://localhost:27017/chat_sdk',
    ),
    ChatModule.forRoot({
      apiKey: process.env.CHAT_API_KEY || 'chat_dev_key',
      mode: (process.env.CHAT_MODE as 'managed' | 'external-db') || 'managed',
    }),
  ],
})
export class AppModule {}
