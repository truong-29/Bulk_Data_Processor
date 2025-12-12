import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DatabaseModule } from './database/database.module';
import { RepositoriesModule } from './repositories';
import { StreamModule } from './stream';
import { ValidationModule } from './validation';
import { QueueModule } from './queue';
import { WebSocketModule } from './websocket';
import { UploadModule } from './upload';
import { SystemModule } from './system';
import { DynamicSchemaModule } from './dynamic-schema';
import { databaseConfig, redisConfig, queueConfig } from './config';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      load: [databaseConfig, redisConfig, queueConfig],
    }),
    DatabaseModule,
    RepositoriesModule,
    StreamModule,
    ValidationModule,
    QueueModule,
    WebSocketModule,
    UploadModule,
    SystemModule,
    DynamicSchemaModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
