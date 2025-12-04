/* eslint-disable @typescript-eslint/no-explicit-any */
// @ts-nocheck
'use client';

import { useRef, useMemo, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Line, Html } from '@react-three/drei';
import * as THREE from 'three';
import { TopologyData, TopologyViewMode, NetworkNode, NetworkLink } from '@/types/topology';

interface ThreeDTopologyProps {
  data: TopologyData;
  className?: string;
  viewMode?: TopologyViewMode;
  onViewModeChange?: (mode: TopologyViewMode) => void;
  editable?: boolean;
}

// 노드 타입에 따른 색상 정의
const NODE_COLORS: Record<string, string> = {
  switch: '#3b82f6', // blue
  router: '#8b5cf6', // purple
  host: '#10b981', // green
  controller: '#f59e0b', // amber
  firewall: '#ef4444', // red
  group: '#6b7280', // gray
  vtep: '#06b6d4', // cyan
};

// 노드 타입에 따른 형태
const NODE_SHAPES: Record<string, 'box' | 'sphere' | 'cylinder'> = {
  switch: 'box',
  router: 'cylinder',
  host: 'sphere',
  controller: 'box',
  firewall: 'box',
  group: 'sphere',
  vtep: 'cylinder',
};

// 3D 공간에서 노드 위치 계산 (계층적 레이아웃)
function calculateNodePosition(node: NetworkNode, index: number, totalNodes: number, viewMode: TopologyViewMode): [number, number, number] {
  if (viewMode === 'physical') {
    // 물리적 뷰: 계층 구조 (Spine, Leaf, Access, Host)
    const layer = node.layer || 0;
    const radius = 15 - layer * 3; // 상위 계층일수록 작은 반지름
    const angleStep = (Math.PI * 2) / Math.max(totalNodes, 1);
    const angle = index * angleStep;

    return [
      Math.cos(angle) * radius,
      layer * 5, // Y축은 계층
      Math.sin(angle) * radius,
    ];
  } else {
    // 논리적 뷰: VLAN 기반 그룹화
    const vlan = node.vlan || 0;
    const vlanGroup = vlan % 4;
    const angleStep = (Math.PI * 2) / Math.max(totalNodes, 1);
    const angle = index * angleStep;
    const radius = 10;

    return [
      Math.cos(angle) * radius + vlanGroup * 8 - 12,
      Math.sin(vlanGroup * 0.5) * 5,
      Math.sin(angle) * radius,
    ];
  }
}

// 개별 노드 컴포넌트
function Node({ node, position, onClick, isSelected }: {
  node: NetworkNode;
  position: [number, number, number];
  onClick: () => void;
  isSelected: boolean;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  useFrame((state) => {
    if (meshRef.current && hovered) {
      meshRef.current.rotation.y += 0.02;
    }
  });

  const color = NODE_COLORS[node.type] || '#6b7280';
  const shape = NODE_SHAPES[node.type] || 'box';
  const scale = isSelected ? 1.3 : hovered ? 1.2 : 1.0;

  return (
    <group position={position}>
      <mesh
        ref={meshRef}
        onClick={onClick}
        onPointerOver={() => setHovered(true)}
        onPointerOut={() => setHovered(false)}
        scale={scale}
      >
        {shape === 'sphere' && <sphereGeometry args={[0.5, 16, 16]} />}
        {shape === 'cylinder' && <cylinderGeometry args={[0.4, 0.4, 0.8, 16]} />}
        {shape === 'box' && <boxGeometry args={[0.8, 0.8, 0.8]} />}
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={isSelected ? 0.5 : hovered ? 0.3 : 0.1}
          metalness={0.3}
          roughness={0.4}
        />
      </mesh>
      {(hovered || isSelected) && (
        <Html distanceFactor={10}>
          <div className="bg-gray-900 text-white px-3 py-2 rounded-lg shadow-lg text-xs whitespace-nowrap pointer-events-none">
            <div className="font-bold">{node.label}</div>
            <div className="text-gray-300">{node.type}</div>
            {node.ip && <div className="text-gray-400">{node.ip}</div>}
          </div>
        </Html>
      )}
    </group>
  );
}

// 연결선 컴포넌트
function Link({ link, sourcePos, targetPos }: {
  link: NetworkLink;
  sourcePos: [number, number, number];
  targetPos: [number, number, number];
}) {
  const color = useMemo(() => {
    switch (link.status) {
      case 'active':
        return link.utilization > 80 ? '#f59e0b' : '#10b981'; // amber or green
      case 'congested':
        return '#ef4444'; // red
      case 'down':
        return '#6b7280'; // gray
      default:
        return '#3b82f6'; // blue
    }
  }, [link.status, link.utilization]);

  const lineWidth = useMemo(() => {
    if (link.type === 'vxlan' || link.isVxlanTunnel) {
      return 3;
    }
    return Math.max(1, (link.bandwidth / 10000) * 2);
  }, [link.bandwidth, link.type, link.isVxlanTunnel]);

  return (
    <Line
      points={[sourcePos, targetPos]}
      color={color}
      lineWidth={lineWidth}
      dashed={link.type === 'vxlan' || link.isVxlanTunnel}
      dashScale={2}
      dashSize={0.5}
      gapSize={0.3}
    />
  );
}

// 3D 장면 컴포넌트
function Scene({ data, viewMode, onNodeClick, selectedNodeId }: {
  data: TopologyData;
  viewMode: TopologyViewMode;
  onNodeClick: (nodeId: string) => void;
  selectedNodeId: string | null;
}) {
  const groupRef = useRef<THREE.Group>(null);

  // 자동 회전
  useFrame(() => {
    if (groupRef.current) {
      groupRef.current.rotation.y += 0.001;
    }
  });

  // 노드 위치 계산
  const nodePositions = useMemo(() => {
    const positions = new Map<string, [number, number, number]>();
    data.nodes.forEach((node, index) => {
      positions.set(node.id, calculateNodePosition(node, index, data.nodes.length, viewMode));
    });
    return positions;
  }, [data.nodes, viewMode]);

  return (
    <>
      {/* 조명 */}
      <ambientLight intensity={0.5} />
      <pointLight position={[10, 10, 10]} intensity={1} />
      <pointLight position={[-10, -10, -10]} intensity={0.5} />
      <directionalLight position={[0, 10, 5]} intensity={0.5} />

      {/* 노드와 연결선 */}
      <group ref={groupRef}>
        {/* 연결선 먼저 렌더링 */}
        {data.links.map((link) => {
          const sourcePos = nodePositions.get(link.source);
          const targetPos = nodePositions.get(link.target);
          if (!sourcePos || !targetPos) return null;
          return (
            <Link
              key={link.id}
              link={link}
              sourcePos={sourcePos}
              targetPos={targetPos}
            />
          );
        })}

        {/* 노드 렌더링 */}
        {data.nodes.map((node) => {
          const position = nodePositions.get(node.id);
          if (!position) return null;
          return (
            <Node
              key={node.id}
              node={node}
              position={position}
              onClick={() => onNodeClick(node.id)}
              isSelected={selectedNodeId === node.id}
            />
          );
        })}
      </group>

      {/* 카메라 컨트롤 */}
      <OrbitControls
        enableDamping
        dampingFactor={0.05}
        rotateSpeed={0.5}
        zoomSpeed={1.2}
        minDistance={10}
        maxDistance={100}
      />

      {/* 그리드 헬퍼 */}
      <gridHelper args={[50, 50, '#444444', '#222222']} position={[0, -5, 0]} />
    </>
  );
}

// 메인 컴포넌트
export function ThreeDTopology({
  data,
  className = '',
  viewMode = 'physical',
  onViewModeChange,
  editable = false,
}: ThreeDTopologyProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const handleNodeClick = (nodeId: string) => {
    setSelectedNodeId(nodeId);
  };

  return (
    <div className={`relative ${className}`}>
      {/* 컨트롤 패널 */}
      <div className="absolute top-4 left-4 z-10 bg-white dark:bg-gray-800 rounded-lg shadow-lg p-4 space-y-2">
        <div className="text-sm font-semibold text-gray-900 dark:text-white">
          3D 네트워크 토폴로지
        </div>
        <div className="text-xs text-gray-600 dark:text-gray-400">
          마우스로 회전, 줌, 팬 조작
        </div>
        <div className="pt-2 border-t border-gray-200 dark:border-gray-700 space-y-1">
          <div className="text-xs">
            <span className="text-gray-600 dark:text-gray-400">노드:</span>
            <span className="ml-2 font-semibold text-gray-900 dark:text-white">{data.nodes.length}</span>
          </div>
          <div className="text-xs">
            <span className="text-gray-600 dark:text-gray-400">연결:</span>
            <span className="ml-2 font-semibold text-gray-900 dark:text-white">{data.links.length}</span>
          </div>
        </div>
      </div>

      {/* 범례 */}
      <div className="absolute top-4 right-4 z-10 bg-white dark:bg-gray-800 rounded-lg shadow-lg p-4">
        <div className="text-sm font-semibold text-gray-900 dark:text-white mb-3">
          노드 타입
        </div>
        <div className="space-y-2">
          {Object.entries(NODE_COLORS).map(([type, color]) => (
            <div key={type} className="flex items-center gap-2 text-xs">
              <div
                className="w-3 h-3 rounded"
                style={{ backgroundColor: color }}
              />
              <span className="text-gray-700 dark:text-gray-300 capitalize">
                {type}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 선택된 노드 정보 */}
      {selectedNodeId && (
        <div className="absolute bottom-4 left-4 z-10 bg-white dark:bg-gray-800 rounded-lg shadow-lg p-4">
          {(() => {
            const node = data.nodes.find((n) => n.id === selectedNodeId);
            if (!node) return null;
            return (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold text-gray-900 dark:text-white">
                    {node.label}
                  </div>
                  <button
                    onClick={() => setSelectedNodeId(null)}
                    className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                  >
                    ✕
                  </button>
                </div>
                <div className="text-xs space-y-1">
                  <div>
                    <span className="text-gray-600 dark:text-gray-400">Type:</span>
                    <span className="ml-2 text-gray-900 dark:text-white">{node.type}</span>
                  </div>
                  {node.ip && (
                    <div>
                      <span className="text-gray-600 dark:text-gray-400">IP:</span>
                      <span className="ml-2 text-gray-900 dark:text-white">{node.ip}</span>
                    </div>
                  )}
                  {node.vlan && (
                    <div>
                      <span className="text-gray-600 dark:text-gray-400">VLAN:</span>
                      <span className="ml-2 text-gray-900 dark:text-white">{node.vlan}</span>
                    </div>
                  )}
                  <div>
                    <span className="text-gray-600 dark:text-gray-400">Status:</span>
                    <span className={`ml-2 ${
                      node.status === 'active' ? 'text-green-600' :
                      node.status === 'warning' ? 'text-yellow-600' :
                      node.status === 'error' ? 'text-red-600' :
                      'text-gray-600'
                    }`}>
                      {node.status}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* 3D Canvas */}
      <Canvas
        camera={{ position: [25, 15, 25], fov: 60 }}
        className="w-full h-full"
        gl={{ antialias: true, alpha: true }}
      >
        <Scene
          data={data}
          viewMode={viewMode}
          onNodeClick={handleNodeClick}
          selectedNodeId={selectedNodeId}
        />
      </Canvas>
    </div>
  );
}
