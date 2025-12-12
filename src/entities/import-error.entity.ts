import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { UploadSession } from './upload-session.entity';

/**
 * ImportError Entity
 * @description Stores validation errors for failed records during import
 * Requirements: 2.4
 */
@Entity('import_errors')
export class ImportError {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'session_id' })
  sessionId: string;

  @ManyToOne(() => UploadSession, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: UploadSession;

  @Column({ type: 'int', name: 'row_number' })
  rowNumber: number;

  @Column({ type: 'text', name: 'error_message' })
  errorMessage: string;

  @Column({ type: 'jsonb', name: 'raw_data', nullable: true })
  rawData: Record<string, any> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
