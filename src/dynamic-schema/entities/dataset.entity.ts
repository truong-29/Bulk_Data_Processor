import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { DataSchema } from './data-schema.entity';

/**
 * Dataset Entity
 * @description Lưu thông tin mỗi bộ dữ liệu đã import, liên kết với DataSchema
 * Requirements: 6.1, 6.2
 */
@Entity('datasets')
export class Dataset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @ManyToOne(() => DataSchema, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'schema_id' })
  schema: DataSchema;

  @Column({ name: 'schema_id', type: 'uuid' })
  schemaId: string;

  @Column({ name: 'table_name', type: 'varchar', length: 100, unique: true })
  tableName: string;

  @Column({ name: 'row_count', type: 'integer', default: 0 })
  rowCount: number;

  @Column({ type: 'varchar', length: 50, default: 'active' })
  status: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
