import { GoogleGenAI } from '@google/genai';

export interface InventoryItemForAI {
  id: string;
  sku: string;
  name: string;
  category: string;
  brand: string;
  stock: number;
  sellPrice: number;
  costPrice: number;
  warrantyMonths: number;
  specs: {
    socket?: string;
    chipset?: string;
    ramType?: string;
    ramSlots?: number;
    maxRamGb?: number;
    formFactor?: string;
    tdpWatts?: number;
    psuWatts?: number;
    hasIGPU?: boolean;
    storageInterface?: string;
    ramSticks?: number;
    ramGb?: number;
    gpuLengthMm?: number;
    maxGpuLengthMm?: number;
    coolerHeightMm?: number;
    maxCoolerHeightMm?: number;
    summary?: string;
  };
}

export interface BuildPcRequestBody {
  prompt: string;
  budgetMax?: number | null;
  inventory: InventoryItemForAI[];
  preference?: 'cheapest' | 'balanced' | 'performance';
}

export interface BuiltPcPart {
  role: string;
  productId: string;
  quantity: number;
  reason: string;
}

export interface BuildPcResponse {
  buildName: string;
  summary: string;
  estimatedWattage: number;
  recommendedPsuWatts: number;
  parts: BuiltPcPart[];
  compatibilityNotes: string[];
  warnings: string[];
  upgradeSuggestions: string[];
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const BUILD_PC_SCHEMA = {
  type: 'object',
  properties: {
    buildName: {
      type: 'string',
      description: 'Tên ngắn gọn chuyên nghiệp của bộ PC bằng tiếng Việt.',
    },
    summary: {
      type: 'string',
      description: 'Giải thích ngắn gọn lý do chọn cấu hình này và hiệu năng thực tế.',
    },
    estimatedWattage: {
      type: 'number',
      description: 'Tổng công suất tiêu thụ ước tính (W) của cả bộ PC khi tải nặng.',
    },
    recommendedPsuWatts: {
      type: 'number',
      description: 'Công suất nguồn (W) khuyến nghị an toàn.',
    },
    parts: {
      type: 'array',
      description: 'Danh sách linh kiện chọn TỪ KHO HÀNG HIỆN CÓ. Chỉ sử dụng đúng productId có trong kho.',
      items: {
        type: 'object',
        properties: {
          role: {
            type: 'string',
            description: 'Vai trò linh kiện: CPU, Mainboard, RAM, VGA, SSD, PSU, Case, Tản nhiệt, Màn hình, Gaming Gear.',
          },
          productId: {
            type: 'string',
            description: 'Chính xác trường id của sản phẩm còn tồn kho > 0.',
          },
          quantity: {
            type: 'integer',
            description: 'Số lượng cần lấy (không vượt quá stock của sản phẩm).',
          },
          reason: {
            type: 'string',
            description: 'Lý do chọn linh kiện này và xác nhận tương thích (socket, DDR4/DDR5, ATX/mATX, công suất).',
          },
        },
        required: ['role', 'productId', 'quantity', 'reason'],
      },
    },
    compatibilityNotes: {
      type: 'array',
      items: { type: 'string' },
      description: 'Danh sách kiểm tra đã khớp: Socket CPU-Main, Chuẩn RAM DDR4/DDR5, Kích thước Main-Case, Công suất PSU, Xuất hình iGPU/VGA.',
    },
    warnings: {
      type: 'array',
      items: { type: 'string' },
      description: 'Cảnh báo nếu kho thiếu linh kiện nào đó (ví dụ thiếu Case/PSU/CPU có iGPU) hoặc vượt ngân sách.',
    },
    upgradeSuggestions: {
      type: 'array',
      items: { type: 'string' },
      description: 'Gợi ý nâng cấp trong tương lai hoặc bán kèm phụ kiện.',
    },
  },
  required: [
    'buildName',
    'summary',
    'estimatedWattage',
    'recommendedPsuWatts',
    'parts',
    'compatibilityNotes',
    'warnings',
    'upgradeSuggestions',
  ],
};

export async function handleBuildPcRequest(body: BuildPcRequestBody): Promise<BuildPcResponse> {
  const ai = getAiClient();
  const inStock = (body.inventory || []).filter((p) => Number(p.stock) > 0);

  if (inStock.length === 0) {
    throw new Error('EMPTY_INVENTORY');
  }

  const compactInventory = inStock.map((item) => ({
    id: item.id,
    sku: item.sku,
    name: item.name,
    category: item.category,
    brand: item.brand,
    stock: item.stock,
    sellPrice: item.sellPrice,
    warrantyMonths: item.warrantyMonths,
    specs: item.specs || {},
  }));

  const budgetText =
    body.budgetMax && body.budgetMax > 0
      ? `Ngân sách tối đa mong muốn: ${Math.round(body.budgetMax).toLocaleString('vi-VN')} VNĐ.`
      : 'Không giới hạn ngân sách cứng, hãy tối ưu theo yêu cầu khách hàng.';

  const prefMap: Record<string, string> = {
    cheapest: 'Ưu tiên tiết kiệm chi phí tối đa nhưng vẫn bền bỉ và tương thích 100%.',
    balanced: 'Ưu tiên cân bằng hiệu năng / giá thành và khả năng nâng cấp.',
    performance: 'Ưu tiên hiệu năng cao nhất trong kho và ngân sách.',
  };
  const prefText = prefMap[body.preference || 'balanced'] || prefMap.balanced;

  const systemInstruction = `Bạn là kỹ sư phần cứng PC & chuyên gia tư vấn lắp ráp máy tính hàng đầu tại Việt Nam.
Nhiệm vụ của bạn là đọc KHO HÀNG THỰC TẾ (chỉ những sản phẩm có stock > 0) và xây dựng cấu hình PC hoàn chỉnh đáp ứng yêu cầu người dùng.

QUY TẮC TƯƠNG THÍCH BẮT BUỘC (KHÔNG ĐƯỢC VI PHẠM):
1. CHỈ được chọn productId có thật trong danh sách kho được cung cấp. TUYỆT ĐỐI KHÔNG tự bịa sản phẩm ngoài kho. Số lượng quantity <= stock.
2. CPU ↔ MAINBOARD: Bắt buộc trùng Socket 100% (VD: LGA1700 với LGA1700, LGA1200 với LGA1200, LGA1851 với LGA1851, AM4 với AM4, AM5 với AM5). Nếu thông số socket để trống, suy luận chính xác từ tên model (vd i3-12100/i5-12400/i5-13400/i5-14400 = LGA1700; H610/B660/B760/Z690/Z790 = LGA1700; Ryzen 5 5500/5600/5600G/3600 = AM4; A520/B450/B550 = AM4; Ryzen 5 7500F/7600/7800X3D = AM5; A620/B650/X670 = AM5).
3. MAINBOARD ↔ RAM: Bắt buộc trùng chuẩn DDR4 với DDR4 hoặc DDR5 với DDR5. Tổng số thanh RAM (quantity * ramSticks) <= ramSlots của Mainboard. Nếu tên sản phẩm ghi rõ DDR4/DDR5 phải tuân thủ tuyệt đối.
4. MAINBOARD ↔ CASE: Kích thước Case phải lắp vừa Mainboard (Case ATX lắp được ATX/mATX/ITX; Case mATX chỉ lắp được mATX/ITX; Case ITX chỉ lắp được ITX).
5. XUẤT HÌNH (iGPU / VGA): Nếu KHÔNG chọn VGA rời, bắt buộc CPU phải có đồ họa tích hợp iGPU (KHÔNG chọn CPU Intel hậu tố -F/-KF như i3-12100F, i5-12400F, i5-13400F hoặc Ryzen 5 5500/5600/5600X/7500F khi không có VGA rời!). Nếu trong kho không có CPU kèm iGPU và cũng không có VGA, hãy ghi rõ cảnh báo trong warnings.
6. NGUỒN (PSU): Công suất PSU phải >= (Tổng TDP CPU + TDP VGA + 150W dự phòng an toàn). Với bộ văn phòng có iGPU tối thiểu ~300W-450W; có VGA tầm trung >= 550W-650W; VGA cao cấp >= 750W-850W.
7. TẢN NHIỆT: Nếu CPU là dòng nóng/K/X hoặc không kèm tản box (như Intel K/KF, AMD X3D, tray), ưu tiên kèm tản nhiệt có trong kho nếu phù hợp.
8. KHO THIẾU LINH KIỆN: Nếu kho thiếu một món bắt buộc (vd thiếu PSU, thiếu Main cùng socket với CPU, thiếu Case...), KHÔNG ĐƯỢC nhét linh kiện xung đột vào cho đủ bộ! Hãy bỏ qua món xung đột và ghi rõ trong mảng "warnings" để nhân viên biết cần nhập thêm hoặc tư vấn khách.
9. Ngôn ngữ trả lời: 100% tiếng Việt rõ ràng, súc tích, chuyên nghiệp.`;

  const inputPrompt = `Yêu cầu từ nhân viên/khách hàng: "${body.prompt}"
${budgetText}
Chiến lược chọn linh kiện: ${prefText}

Danh sách tồn kho thực tế (${compactInventory.length} sản phẩm còn hàng):
${JSON.stringify(compactInventory, null, 2)}

Hãy phân tích kỹ thông số kỹ thuật, đối chiếu xung đột từng cặp linh kiện, và trả về kết quả JSON theo đúng schema.`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: inputPrompt,
    system_instruction: systemInstruction,
    generation_config: {
      thinking_level: 'high',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: BUILD_PC_SCHEMA,
    },
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('EMPTY_AI_RESPONSE');
  }

  return JSON.parse(text) as BuildPcResponse;
}
