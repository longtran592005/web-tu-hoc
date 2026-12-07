import { describe, expect, it } from 'vitest';
import { checkSimulatedStructure, simulateCompile } from '@/lib/judge-sim';

/**
 * Kiểm thử **chấm mô phỏng** cho C/C++/Java/Python (mốc 5, mục 1).
 *
 * Bản demo không có sandbox biên dịch thật nên nhóm ngôn ngữ này dùng luật cấu trúc
 * tất định. Test ghi rõ đây là mô phỏng để không ai hiểu nhầm là chấm thật.
 */

describe('judge-sim · biên dịch mô phỏng', () => {
  it('phát hiện ngoặc nhọn không cân bằng thành lỗi biên dịch', () => {
    const result = simulateCompile('cpp', 'int main() {\n  return 0;\n');
    expect(result.ok).toBe(false);
    expect(result.compileError).toContain('ngoặc nhọn');
  });

  it('phát hiện ngoặc tròn và ngoặc vuông lệch', () => {
    expect(simulateCompile('c', 'int main() {\n  printf("a";\n}').compileError).toContain('ngoặc tròn');
    expect(simulateCompile('c', 'int main() {\n  int a[2 = 3;\n}').compileError).toContain('ngoặc vuông');
  });

  it('bỏ qua ngoặc nằm trong chuỗi và chú thích', () => {
    const code = [
      '#include <stdio.h>',
      'int main() {',
      '  /* { } ( ) [ ] */',
      '  printf("{[(}])");',
      '  return 0;',
      '}',
    ].join('\n');
    expect(simulateCompile('c', code).ok).toBe(true);
  });

  it('báo thiếu dấu ; ở dòng tương ứng', () => {
    const code = ['#include <stdio.h>', 'int main() {', '  int x = 1', '  return 0;', '}'].join('\n');
    const result = simulateCompile('cpp', code);
    expect(result.ok).toBe(false);
    expect(result.compileError).toContain('dòng 3');
    expect(result.compileError).toContain(';');
  });

  it('yêu cầu tệp Java phải có khai báo class', () => {
    expect(simulateCompile('java', 'public static void main(String[] args) {}').compileError).toContain('class');
    expect(simulateCompile('java', 'public class Main {\n  public static void main(String[] a) {\n    return;\n  }\n}').ok).toBe(true);
  });

  it('phát hiện thiếu dấu : trong Python', () => {
    const code = ['def solve(x)', '    return x'].join('\n');
    const result = simulateCompile('python', code);
    expect(result.ok).toBe(false);
    expect(result.compileError).toContain('dòng 1');
    expect(result.compileError).toContain(':');
  });

  it('Python đúng cú pháp thì biên dịch mô phỏng thành công', () => {
    const code = ['def solve(x):', '    # tính bình phương', '    return x * x'].join('\n');
    expect(simulateCompile('python', code).ok).toBe(true);
  });
});

describe('judge-sim · kiểm tra cấu trúc bài nộp', () => {
  const rules = {
    requiredFunctions: ['solve'],
    requiredKeywords: ['return'],
    forbiddenKeywords: ['eval('],
  };

  it('báo lỗi khi bài vẫn còn nguyên khung mã gốc', () => {
    const starter = 'def solve(x):\n    pass';
    const result = checkSimulatedStructure(starter, rules, starter);
    expect(result.ok).toBe(false);
    expect(result.failure).toBe('unchanged-starter');
  });

  it('bỏ qua khác biệt khoảng trắng khi so với khung gốc', () => {
    const starter = 'def solve(x):\n    pass';
    const same = 'def solve(x):\n\n        pass   ';
    expect(checkSimulatedStructure(same, rules, starter).failure).toBe('unchanged-starter');
  });

  it('báo thiếu hàm bắt buộc', () => {
    const result = checkSimulatedStructure('def khac(x):\n    return x', rules);
    expect(result.failure).toBe('missing-functions');
    expect(result.detail).toContain('solve');
  });

  it('báo thiếu từ khoá bắt buộc', () => {
    const result = checkSimulatedStructure('def solve(x):\n    pass', rules);
    expect(result.failure).toBe('missing-keywords');
  });

  it('báo dùng từ khoá bị cấm', () => {
    const code = 'def solve(x):\n    return eval(x)';
    const result = checkSimulatedStructure(code, rules);
    expect(result.failure).toBe('forbidden');
    expect(result.detail).toContain('eval(');
  });

  it('đạt khi thoả mọi luật cấu trúc', () => {
    expect(checkSimulatedStructure('def solve(x):\n    return x * 2', rules).ok).toBe(true);
  });

  it('không có luật thì chỉ cần khác khung gốc', () => {
    expect(checkSimulatedStructure('int main() { return 0; }', undefined).ok).toBe(true);
  });
});
