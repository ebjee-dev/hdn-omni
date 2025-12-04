'use client';

import dynamic from 'next/dynamic';

// ReactFlow는 SSR을 지원하지 않으므로 dynamic import 사용
const IsometricTopologyEditor = dynamic(
  () => import('@/components/topology/IsometricTopologyEditor'),
  { ssr: false }
);

export default function TopologyChoisujongPage() {
  return (
    <div className="flex flex-col h-screen">
      {/* 헤더 */}
      <div className="p-6 pb-0">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
              토폴로지 최수종
            </h1>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
              3D 아이소메트릭 네트워크 토폴로지 에디터 - VLAN/VxLAN 구분, 인터랙티브 편집, 트래픽 흐름 애니메이션
            </p>
          </div>
        </div>
      </div>

      {/* 컨텐츠 영역 */}
      <div className="flex-1 p-6 pt-4">
        <div className="h-full bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
          <IsometricTopologyEditor />
        </div>
      </div>
    </div>
  );
}
