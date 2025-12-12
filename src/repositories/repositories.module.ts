import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UploadSession, Product, ImportError } from '../entities';
import { UploadSessionRepository } from './upload-session.repository';
import { ProductRepository } from './product.repository';
import { ImportErrorRepository } from './import-error.repository';

@Module({
  imports: [TypeOrmModule.forFeature([UploadSession, Product, ImportError])],
  providers: [
    UploadSessionRepository,
    ProductRepository,
    ImportErrorRepository,
  ],
  exports: [
    UploadSessionRepository,
    ProductRepository,
    ImportErrorRepository,
    TypeOrmModule,
  ],
})
export class RepositoriesModule {}
