import { Product } from '../types';

export interface CompatibilityCheckItem {
  pair: string;
  status: 'ok' | 'warning' | 'error';
  message: string;
}

export interface CompatibilityReport {
  isCompatible: boolean;
  errorCount: number;
  warningCount: number;
  estimatedWattage: number;
  recommendedPsuWatts: number;
  checks: CompatibilityCheckItem[];
}

function normalizeUpper(s?: string): string {
  return (s || '').toUpperCase().replace(/\s+/g, '');
}

function inferSocket(p: Product): string {
  if (p.specs?.socket) return normalizeUpper(p.specs.socket);
  const name = normalizeUpper(p.name);
  if (/LGA1851|COREULTRA|Z890|B860|H810/.test(name)) return 'LGA1851';
  if (/LGA1700|12100|12400|12600|12700|12900|13100|13400|13500|13600|13700|13900|14100|14400|14600|14700|14900|H610|B660|B760|Z690|Z790/.test(name)) {
    return 'LGA1700';
  }
  if (/LGA1200|10100|10105|10400|10700|11400|11700|H410|H510|B460|B560|Z490|Z590/.test(name)) {
    return 'LGA1200';
  }
  if (/AM5|7500F|7600|7700|7800X3D|7900|7950|9600X|9700X|9800X3D|A620|B650|X670|B850|X870/.test(name)) {
    return 'AM5';
  }
  if (/AM4|3200G|3400G|3600|4600G|5500|5600|5700|5800|5900|A320|A520|B450|B550|X570/.test(name)) {
    return 'AM4';
  }
  return '';
}

function inferRamType(p: Product): 'DDR4' | 'DDR5' | 'DDR3' | '' {
  if (p.specs?.ramType) return p.specs.ramType;
  const name = normalizeUpper(p.name);
  if (/DDR5|D5\b/.test(name)) return 'DDR5';
  if (/DDR4|D4\b/.test(name)) return 'DDR4';
  if (/DDR3|D3\b/.test(name)) return 'DDR3';
  const sock = inferSocket(p);
  if (sock === 'AM5' || sock === 'LGA1851') return 'DDR5';
  if (sock === 'AM4' || sock === 'LGA1200') return 'DDR4';
  return '';
}

function inferFormFactor(p: Product): 'E-ATX' | 'ATX' | 'mATX' | 'ITX' | '' {
  if (p.specs?.formFactor) return p.specs.formFactor;
  const name = normalizeUpper(p.name);
  if (/E-ATX|EATX/.test(name)) return 'E-ATX';
  if (/MATX|M-ATX|MICRO-ATX|MICROATX/.test(name)) return 'mATX';
  if (/MINI-ITX|ITX/.test(name)) return 'ITX';
  if (/ATX/.test(name)) return 'ATX';
  return '';
}

function inferHasIGPU(cpu: Product): boolean | undefined {
  if (typeof cpu.specs?.hasIGPU === 'boolean') return cpu.specs.hasIGPU;
  const name = normalizeUpper(cpu.name);
  // Intel F/KF have NO integrated GPU
  if (/I[3579]-\d{4,5}K?F\b/.test(name) || /F$/.test(name)) return false;
  // AMD APUs (ending in G / GT) have iGPU; Ryzen 7000/9000 non-F have basic iGPU
  if (/RYZEN.*[0-9]{4}G[TX]?\b/.test(name)) return true;
  if (/RYZEN.*[79][0-9]{3}F\b/.test(name)) return false;
  if (/RYZEN.*[79][0-9]{3}/.test(name)) return true;
  if (/RYZEN.*[1-5][0-9]{3}/.test(name)) return false;
  if (/I[3579]-\d{4,5}|PENTIUM|CELERON|ATHLON.*G/.test(name)) return true;
  return undefined;
}

function inferWattage(p: Product): number {
  if (p.specs?.tdpWatts && p.specs.tdpWatts > 0) return p.specs.tdpWatts;
  const name = normalizeUpper(p.name);
  if (p.category === 'CPU') {
    if (/14900|13900|14700|13700/.test(name)) return 220;
    if (/14600|13600|12600K/.test(name)) return 150;
    if (/12400|13400|14400|12100|13100|5600|5500|7500F|7600|7800X3D/.test(name)) return 85;
    return 65;
  }
  if (p.category === 'VGA') {
    if (/4090|5090/.test(name)) return 450;
    if (/4080|5080|7900XTX/.test(name)) return 320;
    if (/4070TI|3080|7900XT|7800XT/.test(name)) return 285;
    if (/4070|3070|6800|7700XT/.test(name)) return 210;
    if (/4060TI|3060TI|3060|6700|7600/.test(name)) return 165;
    if (/4060|3050|1660|6600|2060/.test(name)) return 125;
    if (/1650|1050|1030|730/.test(name)) return 75;
    return 150;
  }
  return 0;
}

function inferPsuWatts(p: Product): number {
  if (p.specs?.psuWatts && p.specs.psuWatts > 0) return p.specs.psuWatts;
  const m = p.name.match(/(\d{3,4})\s*[Ww]/);
  return m ? parseInt(m[1], 10) : 0;
}

const CASE_CAPACITY_RANK: Record<string, number> = {
  ITX: 1,
  mATX: 2,
  ATX: 3,
  'E-ATX': 4,
};

/**
 * Deterministic client-side PC hardware compatibility validator.
 * Double-checks AI recommendations or manual part picks before adding to POS/Quotation.
 */
export function verifyBuildCompatibility(
  selectedParts: Array<{ product: Product; quantity: number }>
): CompatibilityReport {
  const checks: CompatibilityCheckItem[] = [];

  const cpus = selectedParts.filter((s) => s.product.category === 'CPU');
  const mobos = selectedParts.filter((s) => s.product.category === 'Mainboard');
  const rams = selectedParts.filter((s) => s.product.category === 'RAM');
  const vgas = selectedParts.filter((s) => s.product.category === 'VGA');
  const psus = selectedParts.filter((s) => s.product.category === 'PSU');
  const cases = selectedParts.filter((s) => s.product.category === 'Case');

  const cpu = cpus[0]?.product;
  const mobo = mobos[0]?.product;
  const psu = psus[0]?.product;
  const pcCase = cases[0]?.product;

  // 1. CPU <-> Mainboard socket
  if (cpu && mobo) {
    const cpuSock = inferSocket(cpu);
    const moboSock = inferSocket(mobo);
    if (cpuSock && moboSock) {
      if (cpuSock === moboSock) {
        checks.push({
          pair: 'CPU ↔ Mainboard',
          status: 'ok',
          message: `Khớp hoàn toàn Socket ${cpuSock}.`,
        });
      } else {
        checks.push({
          pair: 'CPU ↔ Mainboard',
          status: 'error',
          message: `XUNG ĐỘT SOCKET: CPU dùng ${cpuSock} nhưng Mainboard dùng ${moboSock}.`,
        });
      }
    } else {
      checks.push({
        pair: 'CPU ↔ Mainboard',
        status: 'warning',
        message: 'Chưa đủ thông tin socket trên kho để xác nhận tự động, vui lòng kiểm tra lại.',
      });
    }
  } else {
    checks.push({
      pair: 'CPU ↔ Mainboard',
      status: 'warning',
      message: !cpu ? 'Thiếu CPU trong cấu hình.' : 'Thiếu Mainboard trong cấu hình.',
    });
  }

  // 2. Mainboard <-> RAM type & slot count
  if (mobo && rams.length > 0) {
    const moboRam = inferRamType(mobo);
    let ramError = false;
    let totalSticks = 0;

    for (const r of rams) {
      const rType = inferRamType(r.product);
      const sticksPerUnit = r.product.specs?.ramSticks || 1;
      totalSticks += sticksPerUnit * r.quantity;
      if (moboRam && rType && moboRam !== rType) {
        ramError = true;
        checks.push({
          pair: 'Mainboard ↔ RAM',
          status: 'error',
          message: `XUNG ĐỘT RAM: Mainboard hỗ trợ ${moboRam} nhưng "${r.product.name}" là ${rType}.`,
        });
      }
    }

    const moboSlots = mobo.specs?.ramSlots || 2;
    if (!ramError && totalSticks > moboSlots) {
      checks.push({
        pair: 'Số khe RAM',
        status: 'error',
        message: `Vượt số khe cắm: Chọn ${totalSticks} thanh nhưng Mainboard chỉ có ${moboSlots} khe.`,
      });
    } else if (!ramError && moboRam) {
      checks.push({
        pair: 'Mainboard ↔ RAM',
        status: 'ok',
        message: `Chuẩn ${moboRam} tương thích (${totalSticks}/${moboSlots} khe).`,
      });
    }
  } else if (rams.length === 0) {
    checks.push({
      pair: 'RAM',
      status: 'warning',
      message: 'Cấu hình chưa có RAM.',
    });
  }

  // 3. Case <-> Mainboard form factor
  if (mobo && pcCase) {
    const moboFF = inferFormFactor(mobo);
    const caseFF = inferFormFactor(pcCase);
    if (moboFF && caseFF) {
      if ((CASE_CAPACITY_RANK[caseFF] || 3) >= (CASE_CAPACITY_RANK[moboFF] || 2)) {
        checks.push({
          pair: 'Mainboard ↔ Case',
          status: 'ok',
          message: `Mainboard ${moboFF} lắp vừa Case ${caseFF}.`,
        });
      } else {
        checks.push({
          pair: 'Mainboard ↔ Case',
          status: 'error',
          message: `KHÔNG LẮP VỪA: Mainboard ${moboFF} lớn hơn chuẩn tối đa của Case (${caseFF}).`,
        });
      }
    }
  }

  // 4. Graphics Output Check (iGPU vs Dedicated VGA)
  if (cpu) {
    const hasGpu = vgas.length > 0;
    const hasIGPU = inferHasIGPU(cpu);
    if (hasGpu) {
      checks.push({
        pair: 'Xuất hình ảnh',
        status: 'ok',
        message: `Sử dụng card đồ họa rời ${vgas[0].product.name}.`,
      });
    } else if (hasIGPU === false) {
      checks.push({
        pair: 'Xuất hình ảnh',
        status: 'error',
        message: `KHÔNG THỂ XUẤT HÌNH: CPU "${cpu.name}" không có GPU tích hợp (iGPU) và cấu hình chưa có VGA rời.`,
      });
    } else if (hasIGPU === true) {
      checks.push({
        pair: 'Xuất hình ảnh',
        status: 'ok',
        message: 'CPU có sẵn đồ họa tích hợp (iGPU), phù hợp nhu cầu văn phòng / cơ bản.',
      });
    }
  }

  // 5. Power calculation (PSU headroom)
  const cpuWatts = cpu ? inferWattage(cpu) : 65;
  const gpuWatts = vgas.reduce((sum, v) => sum + inferWattage(v.product) * v.quantity, 0);
  const baseSystemWatts = 65; // Mobo, RAM, SSD, fans
  const estimatedWattage = cpuWatts + gpuWatts + baseSystemWatts;
  const recommendedPsuWatts = Math.max(350, Math.ceil((estimatedWattage + 150) / 50) * 50);

  if (psu) {
    const psuW = inferPsuWatts(psu);
    if (psuW > 0) {
      if (psuW < estimatedWattage + 50) {
        checks.push({
          pair: 'Nguồn (PSU)',
          status: 'error',
          message: `THIẾU CÔNG SUẤT: Nguồn ${psuW}W quá yếu so với mức tải ~${estimatedWattage}W (khuyến nghị ≥ ${recommendedPsuWatts}W).`,
        });
      } else if (psuW < recommendedPsuWatts) {
        checks.push({
          pair: 'Nguồn (PSU)',
          status: 'warning',
          message: `Nguồn ${psuW}W đủ chạy (~${estimatedWattage}W) nhưng nên lên ${recommendedPsuWatts}W để bền hơn.`,
        });
      } else {
        checks.push({
          pair: 'Nguồn (PSU)',
          status: 'ok',
          message: `Nguồn ${psuW}W dư dả cho mức tải ước tính ~${estimatedWattage}W.`,
        });
      }
    }
  } else {
    checks.push({
      pair: 'Nguồn (PSU)',
      status: 'warning',
      message: `Chưa có nguồn trong cấu hình (khuyến nghị ≥ ${recommendedPsuWatts}W).`,
    });
  }

  const errorCount = checks.filter((c) => c.status === 'error').length;
  const warningCount = checks.filter((c) => c.status === 'warning').length;

  return {
    isCompatible: errorCount === 0,
    errorCount,
    warningCount,
    estimatedWattage,
    recommendedPsuWatts,
    checks,
  };
}
