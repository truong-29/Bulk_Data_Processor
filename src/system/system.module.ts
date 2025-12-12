import { Module, forwardRef } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { SystemController } from './system.controller';
import { SystemService } from './system.service';
import { AutoScalingService } from './auto-scaling.service';
import { ScalingCoordinatorService } from './scaling-coordinator.service';
import { StreamModule } from '../stream';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    forwardRef(() => StreamModule),
  ],
  controllers: [SystemController],
  providers: [
    SystemService,
    AutoScalingService,
    ScalingCoordinatorService,
  ],
  exports: [
    SystemService,
    AutoScalingService,
    ScalingCoordinatorService,
  ],
})
export class SystemModule {}
