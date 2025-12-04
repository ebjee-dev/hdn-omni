/* eslint-disable @typescript-eslint/no-explicit-any */
// @ts-nocheck
'use client';

import { useRef, useMemo, useState, useCallback } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls, Line, Html } from '@react-three/drei';
import * as THREE from 'three';
import { TopologyData, TopologyViewMode, NetworkNode, NetworkLink, EditorMode } from '@/types/topology';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Move,
  Plus,
  Trash2,
  Link2,
  MousePointer,
  Edit3,
  Save,
  X,
  Undo,
  Redo,
  Network,
  Server,
  Router,
  Monitor,
  Shield,
  Layers,
} from 'lucide-react';
import { useTopologyEditor } from '@/hooks/useTopologyEditor';
import { NodeEditorModal, LinkEditorModal } from '@/components/monitoring/TopologyEditorModals';
import { Button } from '@/components/common';
import { cn } from '@/lib/utils';

interface IsometricTopologyProps {
  data: TopologyData;
  className?: string;
  viewMode?: TopologyViewMode;
  onViewModeChange?: (mode: TopologyViewMode) => void;
  editable?: boolean;
}

// 장비 타입별 색상 및 스타일 정의
const DEVICE_STYLES: Record<string, { color: string; secondaryColor: string; height: number; width: number; depth: number }> = {
  spine: { color: '#1a1a1a', secondaryColor: '#333333', height: 0.4, width: 1.8, depth: 1.2 },
  leaf: { color: '#1a1a1a', secondaryColor: '#2a2a2a', height: 0.35, width: 1.5, depth: 1.0 },
  access: { color: '#f0f0f0', secondaryColor: '#e0e0e0', height: 0.3, width: 1.2, depth: 0.8 },
  host: { color: '#1a1a1a', secondaryColor: '#333333', height: 0.5, width: 0.6, depth: 0.6 },
  storage: { color: '#0a0a0a', secondaryColor: '#1a1a1a', height: 1.5, width: 1.0, depth: 1.0 },
  controller: { color: '#2563eb', secondaryColor: '#1d4ed8', height: 0.4, width: 1.0, depth: 0.8 },
  router: { color: '#f0f0f0', secondaryColor: '#d0d0d0', height: 0.35, width: 1.3, depth: 0.9 },
  firewall: { color: '#dc2626', secondaryColor: '#b91c1c', height: 0.35, width: 1.2, depth: 0.9 },
  vtep: { color: '#0891b2', secondaryColor: '#0e7490', height: 0.35, width: 1.0, depth: 0.8 },
  default: { color: '#6b7280', secondaryColor: '#4b5563', height: 0.3, width: 1.0, depth: 0.8 },
};

// 노드 타입 옵션
const nodeTypes: { type: NetworkNode['type']; icon: React.ReactNode; label: string }[] = [
  { type: 'switch', icon: <Network className="w-4 h-4" />, label: '스위치' },
  { type: 'router', icon: <Router className="w-4 h-4" />, label: '라우터' },
  { type: 'host', icon: <Monitor className="w-4 h-4" />, label: '호스트' },
  { type: 'controller', icon: <Server className="w-4 h-4" />, label: '컨트롤러' },
  { type: 'firewall', icon: <Shield className="w-4 h-4" />, label: '방화벽' },
  { type: 'vtep', icon: <Layers className="w-4 h-4" />, label: 'VTEP' },
];

// 장비 타입 결정
function getDeviceType(node: NetworkNode): string {
  if (node.type === 'host') return 'host';
  if (node.type === 'controller') return 'controller';
  if (node.type === 'router') return 'router';
  if (node.type === 'firewall') return 'firewall';
  if (node.type === 'vtep') return 'vtep';

  const layer = node.layer || 0;
  if (layer === 0 || node.role === 'spine') return 'spine';
  if (layer === 1 || node.role === 'leaf') return 'leaf';
  if (layer === 2 || node.role === 'access') return 'access';

  const label = node.label.toLowerCase();
  if (label.includes('storage') || label.includes('nas')) return 'storage';
  if (label.includes('spine')) return 'spine';
  if (label.includes('leaf')) return 'leaf';

  return 'access';
}

// 등각투영 레이아웃에서 노드 위치 계산
function calculateIsometricPosition(
  node: NetworkNode,
  index: number,
  nodesByLayer: Map<number, NetworkNode[]>,
  viewMode: TopologyViewMode
): [number, number, number] {
  const layer = node.layer ?? 0;
  const nodesInLayer = nodesByLayer.get(layer) || [];
  const indexInLayer = nodesInLayer.indexOf(node);
  const countInLayer = nodesInLayer.length;

  const horizontalSpacing = 4;
  const verticalOffset = layer * 0.5;

  const layerDepths: Record<number, number> = {
    0: -8,
    1: -2,
    2: 4,
    3: 10,
  };

  const z = layerDepths[layer] ?? (layer * 5);
  const totalWidth = (countInLayer - 1) * horizontalSpacing;
  const startX = -totalWidth / 2;
  const x = startX + indexInLayer * horizontalSpacing;
  const y = verticalOffset;

  return [x, y, z];
}

// 3D 장비 박스 컴포넌트
function DeviceBox({
  node,
  position,
  onClick,
  onDoubleClick,
  isSelected,
  isHovered,
  onHover,
  editorMode,
  isPendingConnection,
}: {
  node: NetworkNode;
  position: [number, number, number];
  onClick: () => void;
  onDoubleClick: () => void;
  isSelected: boolean;
  isHovered: boolean;
  onHover: (hovered: boolean) => void;
  editorMode: EditorMode;
  isPendingConnection: boolean;
}) {
  const meshRef = useRef<THREE.Group>(null);
  const deviceType = getDeviceType(node);
  const style = DEVICE_STYLES[deviceType] || DEVICE_STYLES.default;

  // 모드에 따른 시각적 피드백
  const isDeleteMode = editorMode === 'delete';
  const isLinkMode = editorMode === 'add-link';
  const isEditMode = editorMode === 'edit';

  const scale = isSelected ? 1.15 : isHovered ? 1.08 : 1.0;

  // 모드별 색상 오버레이
  let emissiveColor = style.color;
  let emissiveIntensity = isSelected ? 0.3 : isHovered ? 0.15 : 0;

  if (isDeleteMode && isHovered) {
    emissiveColor = '#ef4444';
    emissiveIntensity = 0.5;
  } else if (isLinkMode && (isHovered || isPendingConnection)) {
    emissiveColor = '#3b82f6';
    emissiveIntensity = isPendingConnection ? 0.6 : 0.4;
  } else if (isEditMode && isHovered) {
    emissiveColor = '#f59e0b';
    emissiveIntensity = 0.4;
  }

  const ledColor = node.status === 'active' ? '#22c55e' :
                   node.status === 'warning' ? '#f59e0b' :
                   node.status === 'error' ? '#ef4444' : '#6b7280';

  return (
    <group
      ref={meshRef}
      position={position}
      scale={scale}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      onDoubleClick={(e) => { e.stopPropagation(); onDoubleClick(); }}
      onPointerOver={(e) => { e.stopPropagation(); onHover(true); }}
      onPointerOut={(e) => { e.stopPropagation(); onHover(false); }}
    >
      <mesh position={[0, style.height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[style.width, style.height, style.depth]} />
        <meshStandardMaterial
          color={style.color}
          metalness={0.6}
          roughness={0.3}
          emissive={emissiveColor}
          emissiveIntensity={emissiveIntensity}
        />
      </mesh>

      <mesh position={[0, style.height + 0.01, 0]} receiveShadow>
        <boxGeometry args={[style.width * 0.9, 0.02, style.depth * 0.6]} />
        <meshStandardMaterial color={style.secondaryColor} metalness={0.4} roughness={0.5} />
      </mesh>

      <mesh position={[style.width * 0.35, style.height / 2, style.depth / 2 + 0.01]}>
        <circleGeometry args={[0.05, 16]} />
        <meshBasicMaterial color={ledColor} />
      </mesh>

      {(deviceType === 'access' || deviceType === 'router') && (
        <mesh position={[0, style.height / 2, style.depth / 2 + 0.01]}>
          <circleGeometry args={[0.15, 32]} />
          <meshBasicMaterial color="#3b82f6" />
        </mesh>
      )}

      {(isHovered || isSelected || isPendingConnection) && (
        <Html
          position={[0, style.height + 0.8, 0]}
          center
          distanceFactor={15}
          style={{ pointerEvents: 'none' }}
        >
          <div className={cn(
            "px-3 py-2 rounded-lg shadow-xl text-xs whitespace-nowrap backdrop-blur-sm border",
            isDeleteMode ? "bg-red-900/95 text-white border-red-700" :
            isLinkMode ? "bg-blue-900/95 text-white border-blue-700" :
            isEditMode ? "bg-amber-900/95 text-white border-amber-700" :
            "bg-gray-900/95 text-white border-gray-700"
          )}>
            <div className="font-bold text-sm">{node.label}</div>
            <div className="text-gray-400 text-xs mt-1">
              {deviceType.toUpperCase()} • {node.status}
            </div>
            {node.ip && <div className="text-gray-500 text-xs">{node.ip}</div>}
            {isDeleteMode && <div className="text-red-400 text-xs mt-1">클릭하여 삭제</div>}
            {isLinkMode && !isPendingConnection && <div className="text-blue-400 text-xs mt-1">클릭하여 연결 시작</div>}
            {isPendingConnection && <div className="text-blue-400 text-xs mt-1">연결 대상 선택 중...</div>}
            {isEditMode && <div className="text-amber-400 text-xs mt-1">더블클릭하여 편집</div>}
          </div>
        </Html>
      )}
    </group>
  );
}

// 네트워크 연결선 컴포넌트
function NetworkConnection({
  sourcePos,
  targetPos,
  link,
  isSelected,
  isHovered,
  onClick,
  onHover,
  editorMode,
}: {
  sourcePos: [number, number, number];
  targetPos: [number, number, number];
  link: NetworkLink;
  isSelected: boolean;
  isHovered: boolean;
  onClick: () => void;
  onHover: (hovered: boolean) => void;
  editorMode: EditorMode;
}) {
  const isDeleteMode = editorMode === 'delete';

  let color = link.status === 'active' ? '#22c55e' :
              link.status === 'congested' ? '#f59e0b' :
              link.status === 'down' ? '#6b7280' : '#22c55e';

  if (isDeleteMode && isHovered) {
    color = '#ef4444';
  } else if (isSelected) {
    color = '#3b82f6';
  } else if (isHovered) {
    color = '#60a5fa';
  }

  const adjustedSource: [number, number, number] = [sourcePos[0], sourcePos[1] + 0.4, sourcePos[2]];
  const adjustedTarget: [number, number, number] = [targetPos[0], targetPos[1] + 0.4, targetPos[2]];

  const midY = Math.max(adjustedSource[1], adjustedTarget[1]) + 1.5;
  const midX = (adjustedSource[0] + adjustedTarget[0]) / 2;
  const midZ = (adjustedSource[2] + adjustedTarget[2]) / 2;

  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(...adjustedSource),
    new THREE.Vector3(midX, midY, midZ),
    new THREE.Vector3(...adjustedTarget)
  );

  const points = curve.getPoints(20);
  const lineWidth = isSelected || isHovered ? 3 : 1.5;

  return (
    <group
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      onPointerOver={(e) => { e.stopPropagation(); onHover(true); }}
      onPointerOut={(e) => { e.stopPropagation(); onHover(false); }}
    >
      <Line
        points={points}
        color={color}
        lineWidth={lineWidth}
        opacity={isHovered || isSelected ? 1 : 0.8}
        transparent
      />
      {/* 클릭 영역 확대를 위한 투명 튜브 */}
      <mesh>
        <tubeGeometry args={[curve, 20, 0.2, 8, false]} />
        <meshBasicMaterial transparent opacity={0} />
      </mesh>
    </group>
  );
}

// 등각투영 그리드 컴포넌트
function IsometricGrid() {
  const gridSize = 40;
  const divisions = 20;
  const lineColor = '#e5e7eb';
  const lineColorDark = '#d1d5db';

  const lines = useMemo(() => {
    const result: [THREE.Vector3, THREE.Vector3][] = [];
    const step = gridSize / divisions;
    const half = gridSize / 2;

    for (let i = 0; i <= divisions; i++) {
      const z = -half + i * step;
      result.push([
        new THREE.Vector3(-half, 0, z),
        new THREE.Vector3(half, 0, z)
      ]);
    }

    for (let i = 0; i <= divisions; i++) {
      const x = -half + i * step;
      result.push([
        new THREE.Vector3(x, 0, -half),
        new THREE.Vector3(x, 0, half)
      ]);
    }

    return result;
  }, []);

  return (
    <group position={[0, -0.01, 0]}>
      {lines.map((points, i) => (
        <Line
          key={i}
          points={points}
          color={i % 5 === 0 ? lineColorDark : lineColor}
          lineWidth={i % 5 === 0 ? 0.8 : 0.4}
          opacity={0.5}
          transparent
        />
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[gridSize, gridSize]} />
        <meshStandardMaterial color="#f9fafb" opacity={0.9} transparent />
      </mesh>
    </group>
  );
}

// 연결 진행 중 라인 컴포넌트
function PendingConnectionLine({
  sourcePos,
  mousePos,
}: {
  sourcePos: [number, number, number];
  mousePos: [number, number, number] | null;
}) {
  if (!mousePos) return null;

  const adjustedSource: [number, number, number] = [sourcePos[0], sourcePos[1] + 0.4, sourcePos[2]];

  return (
    <Line
      points={[adjustedSource, mousePos]}
      color="#3b82f6"
      lineWidth={2}
      dashed
      dashScale={2}
      dashSize={0.5}
      gapSize={0.3}
    />
  );
}

// 3D 장면 컴포넌트
function Scene({
  data,
  viewMode,
  editorMode,
  onNodeClick,
  onNodeDoubleClick,
  onLinkClick,
  selectedNodeId,
  selectedLinkId,
  hoveredNodeId,
  hoveredLinkId,
  onNodeHover,
  onLinkHover,
  pendingConnectionSourceId,
}: {
  data: TopologyData;
  viewMode: TopologyViewMode;
  editorMode: EditorMode;
  onNodeClick: (nodeId: string) => void;
  onNodeDoubleClick: (nodeId: string) => void;
  onLinkClick: (linkId: string) => void;
  selectedNodeId: string | null;
  selectedLinkId: string | null;
  hoveredNodeId: string | null;
  hoveredLinkId: string | null;
  onNodeHover: (nodeId: string | null) => void;
  onLinkHover: (linkId: string | null) => void;
  pendingConnectionSourceId: string | null;
}) {
  const nodesByLayer = useMemo(() => {
    const map = new Map<number, NetworkNode[]>();
    data.nodes.forEach(node => {
      const layer = node.layer ?? 0;
      if (!map.has(layer)) map.set(layer, []);
      map.get(layer)!.push(node);
    });
    return map;
  }, [data.nodes]);

  const nodePositions = useMemo(() => {
    const positions = new Map<string, [number, number, number]>();
    data.nodes.forEach((node, index) => {
      positions.set(node.id, calculateIsometricPosition(node, index, nodesByLayer, viewMode));
    });
    return positions;
  }, [data.nodes, nodesByLayer, viewMode]);

  const pendingSourcePos = pendingConnectionSourceId ? nodePositions.get(pendingConnectionSourceId) : null;

  return (
    <>
      <ambientLight intensity={0.8} />
      <directionalLight
        position={[15, 20, 10]}
        intensity={1.0}
        castShadow
        shadow-mapSize={[2048, 2048]}
      />
      <directionalLight position={[-10, 15, -10]} intensity={0.4} />
      <hemisphereLight args={['#ffffff', '#f0f0f0', 0.5]} />

      <IsometricGrid />

      {data.links.map((link) => {
        const sourcePos = nodePositions.get(link.source);
        const targetPos = nodePositions.get(link.target);
        if (!sourcePos || !targetPos) return null;
        return (
          <NetworkConnection
            key={link.id}
            sourcePos={sourcePos}
            targetPos={targetPos}
            link={link}
            isSelected={selectedLinkId === link.id}
            isHovered={hoveredLinkId === link.id}
            onClick={() => onLinkClick(link.id)}
            onHover={(hovered) => onLinkHover(hovered ? link.id : null)}
            editorMode={editorMode}
          />
        );
      })}

      {pendingSourcePos && (
        <PendingConnectionLine
          sourcePos={pendingSourcePos}
          mousePos={hoveredNodeId && hoveredNodeId !== pendingConnectionSourceId
            ? nodePositions.get(hoveredNodeId) || null
            : null}
        />
      )}

      {data.nodes.map((node) => {
        const position = nodePositions.get(node.id);
        if (!position) return null;

        return (
          <DeviceBox
            key={node.id}
            node={node}
            position={position}
            onClick={() => onNodeClick(node.id)}
            onDoubleClick={() => onNodeDoubleClick(node.id)}
            isSelected={selectedNodeId === node.id}
            isHovered={hoveredNodeId === node.id}
            onHover={(hovered) => onNodeHover(hovered ? node.id : null)}
            editorMode={editorMode}
            isPendingConnection={pendingConnectionSourceId === node.id}
          />
        );
      })}

      <OrbitControls
        enableDamping
        dampingFactor={0.05}
        rotateSpeed={0.5}
        zoomSpeed={1.2}
        minDistance={15}
        maxDistance={80}
        maxPolarAngle={Math.PI / 2.2}
        minPolarAngle={Math.PI / 6}
      />
    </>
  );
}

// 에디터 툴바 컴포넌트
function EditorToolbar({
  mode,
  onModeChange,
  onAddNode,
  onUndo,
  onRedo,
  onSave,
  onCancel,
  canUndo,
  canRedo,
  hasChanges,
}: {
  mode: EditorMode;
  onModeChange: (mode: EditorMode) => void;
  onAddNode: (type: NetworkNode['type']) => void;
  onUndo: () => void;
  onRedo: () => void;
  onSave: () => void;
  onCancel: () => void;
  canUndo: boolean;
  canRedo: boolean;
  hasChanges: boolean;
}) {
  const [showNodeMenu, setShowNodeMenu] = useState(false);

  return (
    <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
      {/* 모드 선택 */}
      <div className="bg-white/95 dark:bg-gray-800/95 rounded-lg shadow-lg p-1.5 flex items-center gap-1 border border-gray-200 dark:border-gray-700 backdrop-blur-sm">
        <button
          onClick={() => onModeChange('view')}
          title="선택 모드"
          className={cn(
            "p-2 rounded-md transition-colors",
            mode === 'view' ? 'bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-400' : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400'
          )}
        >
          <MousePointer className="w-4 h-4" />
        </button>

        <div className="relative">
          <button
            onClick={() => setShowNodeMenu(!showNodeMenu)}
            title="노드 추가"
            className={cn(
              "p-2 rounded-md transition-colors",
              mode === 'add-node' ? 'bg-green-100 dark:bg-green-900 text-green-600 dark:text-green-400' : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400'
            )}
          >
            <Plus className="w-4 h-4" />
          </button>

          {showNodeMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowNodeMenu(false)} />
              <div className="absolute top-full left-0 mt-1 z-50 bg-white dark:bg-gray-800 rounded-lg shadow-xl border border-gray-200 dark:border-gray-700 py-1 min-w-[140px]">
                {nodeTypes.map((nodeType) => (
                  <button
                    key={nodeType.type}
                    onClick={() => {
                      onAddNode(nodeType.type);
                      setShowNodeMenu(false);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                  >
                    {nodeType.icon}
                    <span>{nodeType.label}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <button
          onClick={() => onModeChange('add-link')}
          title="연결 추가"
          className={cn(
            "p-2 rounded-md transition-colors",
            mode === 'add-link' ? 'bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-400' : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400'
          )}
        >
          <Link2 className="w-4 h-4" />
        </button>

        <button
          onClick={() => onModeChange('edit')}
          title="편집 모드"
          className={cn(
            "p-2 rounded-md transition-colors",
            mode === 'edit' ? 'bg-amber-100 dark:bg-amber-900 text-amber-600 dark:text-amber-400' : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400'
          )}
        >
          <Edit3 className="w-4 h-4" />
        </button>

        <button
          onClick={() => onModeChange('delete')}
          title="삭제 모드"
          className={cn(
            "p-2 rounded-md transition-colors",
            mode === 'delete' ? 'bg-red-100 dark:bg-red-900 text-red-600 dark:text-red-400' : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400'
          )}
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {/* 실행 취소/다시 실행 */}
      <div className="bg-white/95 dark:bg-gray-800/95 rounded-lg shadow-lg p-1.5 flex items-center gap-1 border border-gray-200 dark:border-gray-700 backdrop-blur-sm">
        <button
          onClick={onUndo}
          disabled={!canUndo}
          title="실행 취소"
          className="p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <Undo className="w-4 h-4" />
        </button>
        <button
          onClick={onRedo}
          disabled={!canRedo}
          title="다시 실행"
          className="p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <Redo className="w-4 h-4" />
        </button>
      </div>

      {/* 저장/취소 */}
      {hasChanges && (
        <div className="bg-white/95 dark:bg-gray-800/95 rounded-lg shadow-lg p-1.5 flex items-center gap-1 border border-gray-200 dark:border-gray-700 backdrop-blur-sm">
          <button
            onClick={onSave}
            title="저장"
            className="p-2 rounded-md hover:bg-green-100 dark:hover:bg-green-900 text-green-600 dark:text-green-400 transition-colors"
          >
            <Save className="w-4 h-4" />
          </button>
          <button
            onClick={onCancel}
            title="취소"
            className="p-2 rounded-md hover:bg-red-100 dark:hover:bg-red-900 text-red-600 dark:text-red-400 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 현재 모드 표시 */}
      <div className="bg-white/95 dark:bg-gray-800/95 rounded-lg shadow-lg px-3 py-2 border border-gray-200 dark:border-gray-700 backdrop-blur-sm">
        <span className="text-xs font-medium text-gray-600 dark:text-gray-400">
          {mode === 'view' && '🖱️ 선택'}
          {mode === 'add-node' && '➕ 노드 추가'}
          {mode === 'add-link' && '🔗 연결 추가'}
          {mode === 'edit' && '✏️ 편집'}
          {mode === 'delete' && '🗑️ 삭제'}
        </span>
      </div>
    </div>
  );
}

// 메인 컴포넌트
export function IsometricTopology({
  data: initialData,
  className = '',
  viewMode = 'physical',
  onViewModeChange,
  editable = false,
}: IsometricTopologyProps) {
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredLinkId, setHoveredLinkId] = useState<string | null>(null);

  // 모달 상태
  const [nodeModalOpen, setNodeModalOpen] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [editingNode, setEditingNode] = useState<NetworkNode | null>(null);
  const [editingLink, setEditingLink] = useState<NetworkLink | null>(null);
  const [addingNodeType, setAddingNodeType] = useState<NetworkNode['type']>('switch');

  // 에디터 훅 사용
  const editor = useTopologyEditor({
    initialData,
  });

  const {
    data,
    editorState,
    canUndo,
    canRedo,
    hasChanges,
    setMode,
    addNode,
    updateNode,
    deleteNode,
    selectNode,
    addLink,
    updateLink,
    deleteLink,
    selectLink,
    startConnection,
    completeConnection,
    cancelConnection,
    undo,
    redo,
    save,
    cancel,
  } = editor;

  // 노드 클릭 핸들러
  const handleNodeClick = useCallback((nodeId: string) => {
    switch (editorState.mode) {
      case 'view':
        selectNode(nodeId);
        break;
      case 'delete':
        deleteNode(nodeId);
        break;
      case 'add-link':
        if (editorState.pendingConnection) {
          completeConnection(nodeId);
        } else {
          startConnection(nodeId);
        }
        break;
      case 'edit':
        selectNode(nodeId);
        break;
      default:
        selectNode(nodeId);
    }
  }, [editorState.mode, editorState.pendingConnection, selectNode, deleteNode, startConnection, completeConnection]);

  // 노드 더블클릭 핸들러 (편집)
  const handleNodeDoubleClick = useCallback((nodeId: string) => {
    const node = data.nodes.find(n => n.id === nodeId);
    if (node && (editorState.mode === 'edit' || editorState.mode === 'view')) {
      setEditingNode(node);
      setNodeModalOpen(true);
    }
  }, [data.nodes, editorState.mode]);

  // 링크 클릭 핸들러
  const handleLinkClick = useCallback((linkId: string) => {
    switch (editorState.mode) {
      case 'view':
        selectLink(linkId);
        break;
      case 'delete':
        deleteLink(linkId);
        break;
      case 'edit':
        const link = data.links.find(l => l.id === linkId);
        if (link) {
          setEditingLink(link);
          setLinkModalOpen(true);
        }
        break;
      default:
        selectLink(linkId);
    }
  }, [editorState.mode, selectLink, deleteLink, data.links]);

  // 노드 추가 핸들러
  const handleAddNode = useCallback((type: NetworkNode['type']) => {
    setAddingNodeType(type);
    setEditingNode(null);
    setNodeModalOpen(true);
    setMode('add-node');
  }, [setMode]);

  // 노드 저장 핸들러
  const handleNodeSave = useCallback((nodeData: Partial<NetworkNode>) => {
    if (editingNode) {
      updateNode(editingNode.id, nodeData);
    } else {
      addNode({ ...nodeData, type: addingNodeType });
    }
    setNodeModalOpen(false);
    setEditingNode(null);
    setMode('view');
  }, [editingNode, updateNode, addNode, addingNodeType, setMode]);

  // 링크 저장 핸들러
  const handleLinkSave = useCallback((linkData: Partial<NetworkLink>) => {
    if (editingLink) {
      updateLink(editingLink.id, linkData);
    } else {
      addLink(linkData);
    }
    setLinkModalOpen(false);
    setEditingLink(null);
  }, [editingLink, updateLink, addLink]);

  // 통계 계산
  const stats = useMemo(() => {
    const byType = new Map<string, number>();
    data.nodes.forEach(node => {
      const type = getDeviceType(node);
      byType.set(type, (byType.get(type) || 0) + 1);
    });
    return {
      total: data.nodes.length,
      links: data.links.length,
      byType: Object.fromEntries(byType),
    };
  }, [data]);

  const selectedNode = data.nodes.find(n => n.id === editorState.selectedNodeId);

  return (
    <div className={`relative bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 ${className}`}>
      {/* 에디터 툴바 */}
      {editable && (
        <EditorToolbar
          mode={editorState.mode}
          onModeChange={setMode}
          onAddNode={handleAddNode}
          onUndo={undo}
          onRedo={redo}
          onSave={save}
          onCancel={cancel}
          canUndo={canUndo}
          canRedo={canRedo}
          hasChanges={hasChanges}
        />
      )}

      {/* 좌상단: 정보 패널 */}
      <div className="absolute top-16 left-4 z-10 bg-white/95 dark:bg-gray-800/95 rounded-xl shadow-lg p-4 backdrop-blur-sm border border-gray-200 dark:border-gray-700">
        <div className="text-sm font-semibold text-gray-900 dark:text-white mb-2">
          Isometric Network View
        </div>
        <div className="text-xs text-gray-600 dark:text-gray-400 mb-3">
          3D 등각투영 네트워크 토폴로지
        </div>
        <div className="space-y-1.5 text-xs border-t border-gray-200 dark:border-gray-700 pt-3">
          <div className="flex justify-between">
            <span className="text-gray-500 dark:text-gray-400">총 장비:</span>
            <span className="font-semibold text-gray-900 dark:text-white">{stats.total}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-500 dark:text-gray-400">연결:</span>
            <span className="font-semibold text-gray-900 dark:text-white">{stats.links}</span>
          </div>
        </div>
      </div>

      {/* 우상단: 범례 */}
      <div className="absolute top-16 right-4 z-10 bg-white/95 dark:bg-gray-800/95 rounded-xl shadow-lg p-4 backdrop-blur-sm border border-gray-200 dark:border-gray-700">
        <div className="text-sm font-semibold text-gray-900 dark:text-white mb-3">
          장비 유형
        </div>
        <div className="space-y-2">
          {[
            { type: 'spine', label: 'Spine Switch', color: '#1a1a1a' },
            { type: 'leaf', label: 'Leaf Switch', color: '#1a1a1a' },
            { type: 'access', label: 'Access Switch', color: '#f0f0f0', border: true },
            { type: 'host', label: 'Server/Host', color: '#1a1a1a' },
          ].map(({ type, label, color, border }) => (
            <div key={type} className="flex items-center gap-2 text-xs">
              <div
                className={`w-6 h-3 rounded-sm ${border ? 'border border-gray-400' : ''}`}
                style={{ backgroundColor: color }}
              />
              <span className="text-gray-700 dark:text-gray-300">{label}</span>
              {stats.byType[type] && (
                <span className="text-gray-400 ml-auto">({stats.byType[type]})</span>
              )}
            </div>
          ))}
        </div>

        <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
          <div className="text-xs font-medium text-gray-700 dark:text-gray-300 mb-2">연결 상태</div>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs">
              <div className="w-6 h-0.5 bg-green-500 rounded" />
              <span className="text-gray-600 dark:text-gray-400">Active</span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <div className="w-6 h-0.5 bg-amber-500 rounded" />
              <span className="text-gray-600 dark:text-gray-400">Congested</span>
            </div>
          </div>
        </div>
      </div>

      {/* 하단 중앙: 컨트롤 버튼 */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex gap-2">
        <button
          className="p-2 bg-white/95 dark:bg-gray-800/95 rounded-lg shadow-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors border border-gray-200 dark:border-gray-700"
          title="줌 인"
        >
          <ZoomIn className="w-5 h-5 text-gray-700 dark:text-gray-300" />
        </button>
        <button
          className="p-2 bg-white/95 dark:bg-gray-800/95 rounded-lg shadow-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors border border-gray-200 dark:border-gray-700"
          title="줌 아웃"
        >
          <ZoomOut className="w-5 h-5 text-gray-700 dark:text-gray-300" />
        </button>
        <button
          className="p-2 bg-white/95 dark:bg-gray-800/95 rounded-lg shadow-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors border border-gray-200 dark:border-gray-700"
          title="뷰 리셋"
        >
          <RotateCcw className="w-5 h-5 text-gray-700 dark:text-gray-300" />
        </button>
        <button
          className="p-2 bg-white/95 dark:bg-gray-800/95 rounded-lg shadow-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors border border-gray-200 dark:border-gray-700"
          title="팬 모드"
        >
          <Move className="w-5 h-5 text-gray-700 dark:text-gray-300" />
        </button>
      </div>

      {/* 선택된 노드 정보 */}
      {selectedNode && !nodeModalOpen && (
        <div className="absolute bottom-4 left-4 z-10 bg-white/95 dark:bg-gray-800/95 rounded-xl shadow-lg p-4 backdrop-blur-sm border border-gray-200 dark:border-gray-700 min-w-[220px]">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm font-semibold text-gray-900 dark:text-white">
              {selectedNode.label}
            </div>
            <div className="flex gap-1">
              {editable && (
                <button
                  onClick={() => {
                    setEditingNode(selectedNode);
                    setNodeModalOpen(true);
                  }}
                  className="p-1 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                  title="편집"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              )}
              <button
                onClick={() => selectNode(null)}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-gray-400">Type:</span>
              <span className="text-gray-900 dark:text-white capitalize">{getDeviceType(selectedNode)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500 dark:text-gray-400">Status:</span>
              <span className={`font-medium ${
                selectedNode.status === 'active' ? 'text-green-600' :
                selectedNode.status === 'warning' ? 'text-amber-600' :
                selectedNode.status === 'error' ? 'text-red-600' : 'text-gray-600'
              }`}>
                {selectedNode.status}
              </span>
            </div>
            {selectedNode.ip && (
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">IP:</span>
                <span className="text-gray-900 dark:text-white font-mono">{selectedNode.ip}</span>
              </div>
            )}
            {selectedNode.vlan && (
              <div className="flex justify-between">
                <span className="text-gray-500 dark:text-gray-400">VLAN:</span>
                <span className="text-gray-900 dark:text-white">{selectedNode.vlan}</span>
              </div>
            )}
          </div>
          {editable && (
            <div className="mt-3 pt-3 border-t border-gray-200 dark:border-gray-700">
              <button
                onClick={() => deleteNode(selectedNode.id)}
                className="w-full px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-md transition-colors flex items-center justify-center gap-1"
              >
                <Trash2 className="w-3 h-3" />
                삭제
              </button>
            </div>
          )}
        </div>
      )}

      {/* 3D Canvas */}
      <Canvas
        shadows
        camera={{
          position: [25, 20, 25],
          fov: 50,
          near: 0.1,
          far: 1000,
        }}
        className="w-full h-full"
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
        }}
      >
        <Scene
          data={data}
          viewMode={viewMode}
          editorMode={editorState.mode}
          onNodeClick={handleNodeClick}
          onNodeDoubleClick={handleNodeDoubleClick}
          onLinkClick={handleLinkClick}
          selectedNodeId={editorState.selectedNodeId}
          selectedLinkId={editorState.selectedLinkId}
          hoveredNodeId={hoveredNodeId}
          hoveredLinkId={hoveredLinkId}
          onNodeHover={setHoveredNodeId}
          onLinkHover={setHoveredLinkId}
          pendingConnectionSourceId={editorState.pendingConnection?.sourceNodeId || null}
        />
      </Canvas>

      {/* 노드 편집 모달 */}
      <NodeEditorModal
        isOpen={nodeModalOpen}
        onClose={() => {
          setNodeModalOpen(false);
          setEditingNode(null);
        }}
        onSave={handleNodeSave}
        node={editingNode}
        mode={editingNode ? 'edit' : 'add'}
        defaultType={addingNodeType}
      />

      {/* 링크 편집 모달 */}
      <LinkEditorModal
        isOpen={linkModalOpen}
        onClose={() => {
          setLinkModalOpen(false);
          setEditingLink(null);
        }}
        onSave={handleLinkSave}
        link={editingLink}
        mode={editingLink ? 'edit' : 'add'}
        nodes={data.nodes}
      />
    </div>
  );
}
