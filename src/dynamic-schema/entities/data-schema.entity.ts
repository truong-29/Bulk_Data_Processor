import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ColumnDefinition } from '../types/column-definition.types';

/**
 * DataSchema Entity
 * @description Lưu trữ định nghĩa schema (cấu trúc cột) có thể tái sử dụng
 * Requirements: 2.6, 9.1
 */
@Entity('data_schemas')
export class DataSchema {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'jsonb' })
  columns: ColumnDefinition[];

  @Column({ name: 'is_template', type: 'boolean', default: false })
  isTemplate: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
