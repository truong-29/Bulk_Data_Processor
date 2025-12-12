import { Injectable } from '@nestjs/common';
import * as os from 'os';

export interface SystemMetrics {
  cpuUsage: number;
  memoryUsage: number;
  memoryTotal: number;
  memoryUsed: number;
}

@Injectable()
export class SystemService {
  private lastCpuInfo: { idle: number; total: number } | null = null;

  async getMetrics(): Promise<SystemMetrics> {
    const cpuUsage = await this.getCpuUsage();
    const memoryInfo = this.getMemoryInfo();

    return {
      cpuUsage,
      ...memoryInfo,
    };
  }

  private async getCpuUsage(): Promise<number> {
    const cpus = os.cpus();
    
    let totalIdle = 0;
    let totalTick = 0;

    for (const cpu of cpus) {
      for (const type in cpu.times) {
        totalTick += cpu.times[type as keyof typeof cpu.times];
      }
      totalIdle += cpu.times.idle;
    }

    const currentInfo = { idle: totalIdle, total: totalTick };

    if (!this.lastCpuInfo) {
      this.lastCpuInfo = currentInfo;
      // Return a rough estimate for first call
      const idlePercent = (totalIdle / totalTick) * 100;
      return Math.round((100 - idlePercent) * 10) / 10;
    }

    const idleDiff = currentInfo.idle - this.lastCpuInfo.idle;
    const totalDiff = currentInfo.total - this.lastCpuInfo.total;

    this.lastCpuInfo = currentInfo;

    if (totalDiff === 0) {
      return 0;
    }

    const cpuUsage = 100 - (idleDiff / totalDiff) * 100;
    return Math.round(cpuUsage * 10) / 10;
  }

  private getMemoryInfo(): { memoryUsage: number; memoryTotal: number; memoryUsed: number } {
    const totalMemory = os.totalmem();
    const freeMemory = os.freemem();
    const usedMemory = totalMemory - freeMemory;
    const memoryUsage = (usedMemory / totalMemory) * 100;

    return {
      memoryUsage: Math.round(memoryUsage * 10) / 10,
      memoryTotal: totalMemory,
      memoryUsed: usedMemory,
    };
  }
}
