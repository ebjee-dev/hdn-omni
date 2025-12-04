'use client';

import React, { useCallback, useState, useMemo } from 'react';
import {
  ReactFlow,
  Node,
  Edge,
  Controls,
  Background,
  MiniMap,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  NodeProps,
  Panel,
  BackgroundVariant,
  Handle,
  Position,
  useReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Plus,
  Trash2,
  MousePointer,
  Link2,
  Edit3,
  Undo,
  Redo,
  Download,
  Upload,
  Play,
  Pause,
  Filter,
  Layers,
  Eye,
  EyeOff,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// Types
type EditorMode = 'select' | 'add-node' | 'add-link' | 'delete' | 'edit';
type ViewLayer = 'all' | 'underlay' | 'overlay';

// VLAN/VxLAN Color Mapping
const VLAN_COLORS: Record<number, string> = {
  100: '#22c55e',
  200: '#3b82f6',
  300: '#f59e0b',
  400: '#ef4444',
  500: '#8b5cf6',
};

const VXLAN_COLORS: Record<number, string> = {
  5000: '#06b6d4',
  5100: '#10b981',
  5200: '#6366f1',
  5300: '#ec4899',
};

// Custom node data type
interface CustomNodeData extends Record<string, unknown> {
  label: string;
  role?: 'spine' | 'leaf';
  brand: 'dell' | 'samsung' | 'cisco' | 'generic';
  status: 'active' | 'warning' | 'error' | 'inactive';
  vlan?: number;
  vxlan?: number;
  ip?: string;
  layer?: 'underlay' | 'overlay'; // 계층 구분
}

// 3D Realistic Switch Node (Dell style - white/silver)
function SwitchNode({ data, selected }: NodeProps<Node<CustomNodeData>>) {
  const isSpine = data.role === 'spine';
  const statusColor = data.status === 'active' ? '#22c55e' : data.status === 'warning' ? '#f59e0b' : data.status === 'error' ? '#ef4444' : '#6b7280';
  const width = isSpine ? 140 : 120;
  const height = isSpine ? 90 : 80;

  return (
    <div
      className={cn(
        'relative cursor-pointer transition-transform duration-200',
        selected && 'scale-105'
      )}
      style={{ width, height }}
    >
      <Handle type="target" position={Position.Top} className="!bg-transparent !border-0 !w-6 !h-6 !top-0" />
      <Handle type="source" position={Position.Bottom} className="!bg-transparent !border-0 !w-6 !h-6 !bottom-0" />
      <Handle type="target" position={Position.Left} id="left-target" className="!bg-transparent !border-0 !w-6 !h-6 !left-0" />
      <Handle type="source" position={Position.Right} id="right-source" className="!bg-transparent !border-0 !w-6 !h-6 !right-0" />

      <svg
        width="100%"
        height="100%"
        viewBox="0 0 140 90"
        style={{ filter: 'drop-shadow(3px 6px 8px rgba(0,0,0,0.25))' }}
      >
        {/* Main body - Top face (lighter) */}
        <polygon
          points="70,8 130,30 70,52 10,30"
          fill="linear-gradient(#ffffff, #f1f5f9)"
          stroke="#cbd5e1"
          strokeWidth="0.5"
        />
        <polygon
          points="70,8 130,30 70,52 10,30"
          fill="#f8fafc"
        />

        {/* Right face (medium shadow) */}
        <polygon
          points="130,30 130,60 70,82 70,52"
          fill="#e2e8f0"
          stroke="#cbd5e1"
          strokeWidth="0.5"
        />

        {/* Left face (light shadow) */}
        <polygon
          points="10,30 70,52 70,82 10,60"
          fill="#f1f5f9"
          stroke="#cbd5e1"
          strokeWidth="0.5"
        />

        {/* Ventilation holes on top */}
        {[...Array(5)].map((_, i) => (
          <ellipse
            key={`vent-${i}`}
            cx={40 + i * 15}
            cy={25 + i * 2.5}
            rx="4"
            ry="1.5"
            fill="#e2e8f0"
          />
        ))}

        {/* Front panel detail line */}
        <line x1="15" y1="45" x2="65" y2="67" stroke="#cbd5e1" strokeWidth="0.5" />

        {/* Brand logo area on front */}
        <polygon
          points="25,42 55,54 55,62 25,50"
          fill="#3b82f6"
          opacity="0.9"
        />
        <text x="40" y="53" textAnchor="middle" fontSize="7" fill="white" fontWeight="bold">
          {data.brand === 'dell' ? 'DELL' : data.brand === 'cisco' ? 'CISCO' : 'SW'}
        </text>

        {/* Status LED */}
        <circle cx="22" cy="38" r="3" fill={statusColor}>
          <animate attributeName="opacity" values="1;0.5;1" dur="2s" repeatCount="indefinite" />
        </circle>

        {/* Port indicators on right face */}
        {[...Array(6)].map((_, i) => (
          <React.Fragment key={`port-${i}`}>
            <rect
              x={95 + (i % 2) * 12}
              y={42 + Math.floor(i / 2) * 10}
              width="8"
              height="6"
              fill="#1e293b"
              rx="1"
            />
            <circle
              cx={99 + (i % 2) * 12}
              cy={45 + Math.floor(i / 2) * 10}
              r="1"
              fill={i < 4 ? '#22c55e' : '#6b7280'}
            />
          </React.Fragment>
        ))}
      </svg>

      {/* Label */}
      <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap">
        <span className="text-xs font-semibold text-gray-700 dark:text-gray-200 bg-white/90 dark:bg-gray-800/90 px-2 py-0.5 rounded shadow-sm">
          {data.label}
        </span>
      </div>

      {/* VLAN/VxLAN Badge */}
      {(data.vlan || data.vxlan) && (
        <div className="absolute -top-2 -right-2 flex gap-1">
          {data.vlan && (
            <span
              className="text-[9px] px-1.5 py-0.5 rounded text-white font-bold shadow-sm"
              style={{ backgroundColor: VLAN_COLORS[data.vlan] || '#6b7280' }}
            >
              V{data.vlan}
            </span>
          )}
          {data.vxlan && (
            <span
              className="text-[9px] px-1.5 py-0.5 rounded text-white font-bold shadow-sm"
              style={{ backgroundColor: VXLAN_COLORS[data.vxlan] || '#6b7280' }}
            >
              VX{data.vxlan}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

// 3D Realistic Server Node (Samsung style - black)
function ServerNode({ data, selected }: NodeProps<Node<CustomNodeData>>) {
  const statusColor = data.status === 'active' ? '#22c55e' : data.status === 'warning' ? '#f59e0b' : data.status === 'error' ? '#ef4444' : '#6b7280';

  return (
    <div
      className={cn(
        'relative cursor-pointer transition-transform duration-200',
        selected && 'scale-105'
      )}
      style={{ width: 100, height: 70 }}
    >
      <Handle type="target" position={Position.Top} className="!bg-transparent !border-0 !w-6 !h-6 !top-0" />
      <Handle type="source" position={Position.Bottom} className="!bg-transparent !border-0 !w-6 !h-6 !bottom-0" />
      <Handle type="target" position={Position.Left} id="left-target" className="!bg-transparent !border-0 !w-6 !h-6 !left-0" />
      <Handle type="source" position={Position.Right} id="right-source" className="!bg-transparent !border-0 !w-6 !h-6 !right-0" />

      <svg
        width="100%"
        height="100%"
        viewBox="0 0 100 70"
        style={{ filter: 'drop-shadow(3px 5px 6px rgba(0,0,0,0.35))' }}
      >
        {/* Top face */}
        <polygon
          points="50,6 90,22 50,38 10,22"
          fill="#374151"
          stroke="#1f2937"
          strokeWidth="0.5"
        />

        {/* Right face */}
        <polygon
          points="90,22 90,52 50,68 50,38"
          fill="#1f2937"
          stroke="#111827"
          strokeWidth="0.5"
        />

        {/* Left face */}
        <polygon
          points="10,22 50,38 50,68 10,52"
          fill="#374151"
          stroke="#1f2937"
          strokeWidth="0.5"
        />

        {/* Display/Screen area on front */}
        <polygon
          points="18,30 42,42 42,55 18,43"
          fill="#0c4a6e"
          opacity="0.9"
        />

        {/* Screen content - Samsung text */}
        <text x="30" y="44" textAnchor="middle" fontSize="5" fill="#38bdf8" fontWeight="bold">
          {data.brand === 'samsung' ? 'SAMSUNG' : 'SERVER'}
        </text>

        {/* Screen line indicators */}
        <line x1="20" y1="48" x2="40" y2="54" stroke="#38bdf8" strokeWidth="0.5" opacity="0.5" />
        <line x1="20" y1="50" x2="38" y2="55" stroke="#38bdf8" strokeWidth="0.5" opacity="0.3" />

        {/* Status LED */}
        <circle cx="15" cy="28" r="2.5" fill={statusColor}>
          <animate attributeName="opacity" values="1;0.6;1" dur="1.5s" repeatCount="indefinite" />
        </circle>

        {/* Power button */}
        <circle cx="45" cy="28" r="2" fill="#4b5563" stroke="#6b7280" strokeWidth="0.5" />

        {/* Drive bays on right side */}
        {[...Array(3)].map((_, i) => (
          <rect
            key={`drive-${i}`}
            x={60}
            y={30 + i * 10}
            width="22"
            height="7"
            fill="#111827"
            stroke="#374151"
            strokeWidth="0.3"
            rx="0.5"
          />
        ))}
      </svg>

      {/* Label */}
      <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap">
        <span className="text-xs font-semibold text-gray-700 dark:text-gray-200 bg-white/90 dark:bg-gray-800/90 px-2 py-0.5 rounded shadow-sm">
          {data.label}
        </span>
      </div>

      {/* VLAN Badge */}
      {data.vlan && (
        <div className="absolute -top-1 -right-1">
          <span
            className="text-[9px] px-1.5 py-0.5 rounded text-white font-bold shadow-sm"
            style={{ backgroundColor: VLAN_COLORS[data.vlan] || '#6b7280' }}
          >
            V{data.vlan}
          </span>
        </div>
      )}
    </div>
  );
}

// 3D Realistic Storage Node (larger, rack-style)
function StorageNode({ data, selected }: NodeProps<Node<CustomNodeData>>) {
  const statusColor = data.status === 'active' ? '#22c55e' : data.status === 'warning' ? '#f59e0b' : data.status === 'error' ? '#ef4444' : '#6b7280';

  return (
    <div
      className={cn(
        'relative cursor-pointer transition-transform duration-200',
        selected && 'scale-105'
      )}
      style={{ width: 120, height: 120 }}
    >
      <Handle type="target" position={Position.Top} className="!bg-transparent !border-0 !w-6 !h-6 !top-0" />
      <Handle type="source" position={Position.Bottom} className="!bg-transparent !border-0 !w-6 !h-6 !bottom-0" />
      <Handle type="target" position={Position.Left} id="left-target" className="!bg-transparent !border-0 !w-6 !h-6 !left-0" />
      <Handle type="source" position={Position.Right} id="right-source" className="!bg-transparent !border-0 !w-6 !h-6 !right-0" />

      <svg
        width="100%"
        height="100%"
        viewBox="0 0 120 120"
        style={{ filter: 'drop-shadow(4px 8px 12px rgba(0,0,0,0.4))' }}
      >
        {/* Top face */}
        <polygon
          points="60,8 110,28 60,48 10,28"
          fill="#374151"
          stroke="#1f2937"
          strokeWidth="0.5"
        />

        {/* Right face */}
        <polygon
          points="110,28 110,98 60,118 60,48"
          fill="#1f2937"
          stroke="#111827"
          strokeWidth="0.5"
        />

        {/* Left face */}
        <polygon
          points="10,28 60,48 60,118 10,98"
          fill="#374151"
          stroke="#1f2937"
          strokeWidth="0.5"
        />

        {/* Drive bay rows on right face */}
        {[...Array(5)].map((_, row) => (
          [...Array(2)].map((_, col) => (
            <React.Fragment key={`bay-${row}-${col}`}>
              <rect
                x={68 + col * 18}
                y={38 + row * 14}
                width="14"
                height="10"
                fill="#111827"
                stroke="#4b5563"
                strokeWidth="0.3"
                rx="1"
              />
              {/* Drive LED */}
              <circle
                cx={73 + col * 18}
                cy={43 + row * 14}
                r="1.5"
                fill={row < 4 ? '#22c55e' : '#ef4444'}
              />
            </React.Fragment>
          ))
        ))}

        {/* Brand label on left face */}
        <text x="30" y="70" textAnchor="middle" fontSize="8" fill="#9ca3af" fontWeight="bold" transform="rotate(-25, 30, 70)">
          {data.brand === 'samsung' ? 'SAMSUNG' : 'STORAGE'}
        </text>

        {/* Status indicator panel */}
        <polygon
          points="15,40 35,50 35,65 15,55"
          fill="#0f172a"
        />
        <circle cx="22" cy="50" r="3" fill={statusColor}>
          <animate attributeName="opacity" values="1;0.5;1" dur="2s" repeatCount="indefinite" />
        </circle>
        <circle cx="30" cy="54" r="2" fill="#3b82f6" />
      </svg>

      {/* Label */}
      <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap">
        <span className="text-xs font-semibold text-gray-700 dark:text-gray-200 bg-white/90 dark:bg-gray-800/90 px-2 py-0.5 rounded shadow-sm">
          {data.label}
        </span>
      </div>
    </div>
  );
}

// 3D 데스크탑 PC 노드
function DesktopNode({ data, selected }: NodeProps<Node<CustomNodeData>>) {
  const statusColor = data.status === 'active' ? '#22c55e' : data.status === 'warning' ? '#f59e0b' : data.status === 'error' ? '#ef4444' : '#6b7280';

  return (
    <div
      className={cn(
        'relative cursor-pointer transition-transform duration-200',
        selected && 'scale-105'
      )}
      style={{ width: 70, height: 75 }}
    >
      <Handle type="target" position={Position.Top} className="!bg-transparent !border-0 !w-6 !h-6 !top-0" />
      <Handle type="source" position={Position.Bottom} className="!bg-transparent !border-0 !w-6 !h-6 !bottom-0" />

      <svg
        width="100%"
        height="100%"
        viewBox="0 0 70 75"
        style={{ filter: 'drop-shadow(2px 4px 6px rgba(0,0,0,0.3))' }}
      >
        {/* 모니터 - 3D 효과 */}
        <rect x="10" y="5" width="50" height="35" rx="2" fill="#1e293b" stroke="#334155" strokeWidth="1" />
        <rect x="13" y="8" width="44" height="26" rx="1" fill="#0ea5e9" opacity="0.8" />
        {/* 화면 내용 */}
        <rect x="16" y="12" width="18" height="3" fill="white" opacity="0.6" />
        <rect x="16" y="18" width="28" height="2" fill="white" opacity="0.4" />
        <rect x="16" y="23" width="22" height="2" fill="white" opacity="0.4" />

        {/* 모니터 스탠드 */}
        <rect x="30" y="40" width="10" height="8" fill="#475569" />
        <ellipse cx="35" cy="50" rx="15" ry="4" fill="#334155" />

        {/* PC 본체 - 3D 박스 */}
        <polygon points="48,38 65,45 65,70 48,63" fill="#374151" />
        <polygon points="48,38 48,63 35,58 35,33" fill="#4b5563" />
        <polygon points="35,33 48,38 65,45 52,40" fill="#6b7280" />

        {/* 전원 LED */}
        <circle cx="50" cy="55" r="2" fill={statusColor}>
          <animate attributeName="opacity" values="1;0.5;1" dur="2s" repeatCount="indefinite" />
        </circle>
      </svg>

      <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap">
        <span className="text-[9px] font-semibold text-gray-700 dark:text-gray-200 bg-white/90 dark:bg-gray-800/90 px-1.5 py-0.5 rounded shadow-sm">
          {data.label}
        </span>
      </div>

      {data.vlan && (
        <div className="absolute -top-1 -right-1">
          <span className="text-[8px] px-1 py-0.5 rounded text-white font-bold" style={{ backgroundColor: VLAN_COLORS[data.vlan] || '#6b7280' }}>
            V{data.vlan}
          </span>
        </div>
      )}
    </div>
  );
}

// 3D 노트북 노드
function LaptopNode({ data, selected }: NodeProps<Node<CustomNodeData>>) {
  const statusColor = data.status === 'active' ? '#22c55e' : data.status === 'warning' ? '#f59e0b' : data.status === 'error' ? '#ef4444' : '#6b7280';

  return (
    <div
      className={cn(
        'relative cursor-pointer transition-transform duration-200',
        selected && 'scale-105'
      )}
      style={{ width: 65, height: 55 }}
    >
      <Handle type="target" position={Position.Top} className="!bg-transparent !border-0 !w-6 !h-6 !top-0" />
      <Handle type="source" position={Position.Bottom} className="!bg-transparent !border-0 !w-6 !h-6 !bottom-0" />

      <svg
        width="100%"
        height="100%"
        viewBox="0 0 65 55"
        style={{ filter: 'drop-shadow(2px 3px 5px rgba(0,0,0,0.3))' }}
      >
        {/* 화면 - 3D 아이소메트릭 */}
        <polygon points="8,5 57,5 52,30 13,30" fill="#1e293b" />
        <polygon points="11,8 54,8 50,27 15,27" fill="#3b82f6" opacity="0.8" />
        {/* 화면 내용 */}
        <rect x="18" y="12" width="15" height="2" fill="white" opacity="0.6" />
        <rect x="18" y="17" width="22" height="1.5" fill="white" opacity="0.4" />
        <rect x="18" y="21" width="18" height="1.5" fill="white" opacity="0.4" />

        {/* 키보드 베이스 - 3D */}
        <polygon points="5,32 60,32 55,48 10,48" fill="#475569" />
        <polygon points="10,35 55,35 52,45 13,45" fill="#334155" />

        {/* 키보드 키들 */}
        {[...Array(4)].map((_, row) => (
          [...Array(8)].map((_, col) => (
            <rect
              key={`key-${row}-${col}`}
              x={14 + col * 4.5}
              y={36 + row * 2.2}
              width="3.5"
              height="1.5"
              fill="#1e293b"
              rx="0.3"
            />
          ))
        ))}

        {/* 전원 LED */}
        <circle cx="32" cy="50" r="1.5" fill={statusColor}>
          <animate attributeName="opacity" values="1;0.4;1" dur="1.5s" repeatCount="indefinite" />
        </circle>
      </svg>

      <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap">
        <span className="text-[9px] font-semibold text-gray-700 dark:text-gray-200 bg-white/90 dark:bg-gray-800/90 px-1.5 py-0.5 rounded shadow-sm">
          {data.label}
        </span>
      </div>

      {data.vlan && (
        <div className="absolute -top-1 -right-1">
          <span className="text-[8px] px-1 py-0.5 rounded text-white font-bold" style={{ backgroundColor: VLAN_COLORS[data.vlan] || '#6b7280' }}>
            V{data.vlan}
          </span>
        </div>
      )}
    </div>
  );
}

// 3D 스마트폰 노드
function PhoneNode({ data, selected }: NodeProps<Node<CustomNodeData>>) {
  const statusColor = data.status === 'active' ? '#22c55e' : data.status === 'warning' ? '#f59e0b' : data.status === 'error' ? '#ef4444' : '#6b7280';

  return (
    <div
      className={cn(
        'relative cursor-pointer transition-transform duration-200',
        selected && 'scale-105'
      )}
      style={{ width: 35, height: 60 }}
    >
      <Handle type="target" position={Position.Top} className="!bg-transparent !border-0 !w-4 !h-4 !top-0" />
      <Handle type="source" position={Position.Bottom} className="!bg-transparent !border-0 !w-4 !h-4 !bottom-0" />

      <svg
        width="100%"
        height="100%"
        viewBox="0 0 35 60"
        style={{ filter: 'drop-shadow(1px 2px 4px rgba(0,0,0,0.3))' }}
      >
        {/* 폰 바디 - 3D */}
        <rect x="5" y="3" width="25" height="50" rx="4" fill="#1e293b" stroke="#334155" strokeWidth="1" />

        {/* 화면 */}
        <rect x="7" y="8" width="21" height="38" rx="2" fill="#8b5cf6" opacity="0.8" />

        {/* 화면 내용 - 앱 아이콘들 */}
        <rect x="9" y="12" width="6" height="6" rx="1" fill="white" opacity="0.6" />
        <rect x="17" y="12" width="6" height="6" rx="1" fill="#22c55e" opacity="0.8" />
        <rect x="9" y="21" width="6" height="6" rx="1" fill="#f59e0b" opacity="0.8" />
        <rect x="17" y="21" width="6" height="6" rx="1" fill="#3b82f6" opacity="0.8" />
        <rect x="9" y="30" width="6" height="6" rx="1" fill="#ef4444" opacity="0.8" />
        <rect x="17" y="30" width="6" height="6" rx="1" fill="white" opacity="0.6" />

        {/* 상단 스피커/카메라 */}
        <rect x="13" y="5" width="9" height="1.5" rx="0.5" fill="#0f172a" />

        {/* 하단 홈버튼/제스처 바 */}
        <rect x="12" y="48" width="11" height="2" rx="1" fill="#475569" />

        {/* 연결 상태 LED */}
        <circle cx="27" cy="5" r="1.5" fill={statusColor}>
          <animate attributeName="opacity" values="1;0.3;1" dur="1s" repeatCount="indefinite" />
        </circle>
      </svg>

      <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap">
        <span className="text-[8px] font-semibold text-gray-700 dark:text-gray-200 bg-white/90 dark:bg-gray-800/90 px-1 py-0.5 rounded shadow-sm">
          {data.label}
        </span>
      </div>
    </div>
  );
}

// 3D 태블릿 노드
function TabletNode({ data, selected }: NodeProps<Node<CustomNodeData>>) {
  const statusColor = data.status === 'active' ? '#22c55e' : data.status === 'warning' ? '#f59e0b' : data.status === 'error' ? '#ef4444' : '#6b7280';

  return (
    <div
      className={cn(
        'relative cursor-pointer transition-transform duration-200',
        selected && 'scale-105'
      )}
      style={{ width: 55, height: 70 }}
    >
      <Handle type="target" position={Position.Top} className="!bg-transparent !border-0 !w-5 !h-5 !top-0" />
      <Handle type="source" position={Position.Bottom} className="!bg-transparent !border-0 !w-5 !h-5 !bottom-0" />

      <svg
        width="100%"
        height="100%"
        viewBox="0 0 55 70"
        style={{ filter: 'drop-shadow(2px 3px 5px rgba(0,0,0,0.3))' }}
      >
        {/* 태블릿 바디 - 3D */}
        <rect x="5" y="5" width="45" height="58" rx="4" fill="#1e293b" stroke="#334155" strokeWidth="1" />

        {/* 화면 */}
        <rect x="8" y="10" width="39" height="48" rx="2" fill="#10b981" opacity="0.8" />

        {/* 화면 내용 */}
        <rect x="12" y="15" width="20" height="3" fill="white" opacity="0.7" />
        <rect x="12" y="22" width="31" height="2" fill="white" opacity="0.4" />
        <rect x="12" y="27" width="28" height="2" fill="white" opacity="0.4" />
        <rect x="12" y="32" width="25" height="2" fill="white" opacity="0.4" />

        {/* 이미지 플레이스홀더 */}
        <rect x="12" y="38" width="31" height="16" rx="1" fill="white" opacity="0.2" />

        {/* 카메라 */}
        <circle cx="27" cy="7" r="1.5" fill="#0f172a" />

        {/* 홈버튼 */}
        <circle cx="27" cy="61" r="3" fill="#334155" stroke="#475569" strokeWidth="0.5" />

        {/* 상태 LED */}
        <circle cx="45" cy="7" r="1.5" fill={statusColor}>
          <animate attributeName="opacity" values="1;0.3;1" dur="1.2s" repeatCount="indefinite" />
        </circle>
      </svg>

      <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap">
        <span className="text-[9px] font-semibold text-gray-700 dark:text-gray-200 bg-white/90 dark:bg-gray-800/90 px-1.5 py-0.5 rounded shadow-sm">
          {data.label}
        </span>
      </div>

      {data.vlan && (
        <div className="absolute -top-1 -right-1">
          <span className="text-[8px] px-1 py-0.5 rounded text-white font-bold" style={{ backgroundColor: VLAN_COLORS[data.vlan] || '#6b7280' }}>
            V{data.vlan}
          </span>
        </div>
      )}
    </div>
  );
}

// 3D 프린터 노드
function PrinterNode({ data, selected }: NodeProps<Node<CustomNodeData>>) {
  const statusColor = data.status === 'active' ? '#22c55e' : data.status === 'warning' ? '#f59e0b' : data.status === 'error' ? '#ef4444' : '#6b7280';

  return (
    <div
      className={cn(
        'relative cursor-pointer transition-transform duration-200',
        selected && 'scale-105'
      )}
      style={{ width: 70, height: 55 }}
    >
      <Handle type="target" position={Position.Top} className="!bg-transparent !border-0 !w-6 !h-6 !top-0" />
      <Handle type="source" position={Position.Bottom} className="!bg-transparent !border-0 !w-6 !h-6 !bottom-0" />

      <svg
        width="100%"
        height="100%"
        viewBox="0 0 70 55"
        style={{ filter: 'drop-shadow(2px 3px 5px rgba(0,0,0,0.3))' }}
      >
        {/* 프린터 본체 - 3D 아이소메트릭 */}
        <polygon points="10,20 60,20 55,45 15,45" fill="#e5e7eb" />
        <polygon points="10,20 10,35 15,45 15,30" fill="#d1d5db" />
        <polygon points="60,20 60,35 55,45 55,30" fill="#9ca3af" />

        {/* 상단 덮개 */}
        <polygon points="12,8 58,8 60,20 10,20" fill="#f3f4f6" />
        <polygon points="12,8 12,15 10,20 10,13" fill="#e5e7eb" />

        {/* 용지 트레이 */}
        <rect x="20" y="38" width="30" height="4" fill="#f9fafb" stroke="#d1d5db" strokeWidth="0.5" />

        {/* 디스플레이 */}
        <rect x="18" y="24" width="20" height="8" rx="1" fill="#1e293b" />
        <rect x="20" y="26" width="16" height="4" fill="#22c55e" opacity="0.8" />

        {/* 버튼들 */}
        <circle cx="45" cy="28" r="2.5" fill="#3b82f6" />
        <circle cx="52" cy="28" r="2.5" fill="#ef4444" />

        {/* 상태 LED */}
        <circle cx="15" cy="13" r="2" fill={statusColor}>
          <animate attributeName="opacity" values="1;0.4;1" dur="1.5s" repeatCount="indefinite" />
        </circle>
      </svg>

      <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap">
        <span className="text-[9px] font-semibold text-gray-700 dark:text-gray-200 bg-white/90 dark:bg-gray-800/90 px-1.5 py-0.5 rounded shadow-sm">
          {data.label}
        </span>
      </div>
    </div>
  );
}

// 3D 오버레이 평면 노드 (계층 구분을 위한 배경 평면)
function OverlayPlaneNode({ data }: NodeProps<Node<CustomNodeData>>) {
  return (
    <div style={{ width: 700, height: 180, pointerEvents: 'none' }}>
      <svg width="100%" height="100%" viewBox="0 0 700 180">
        <defs>
          <linearGradient id="overlay-plane-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.08" />
            <stop offset="50%" stopColor="#0891b2" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.06" />
          </linearGradient>
          <filter id="plane-shadow">
            <feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#06b6d4" floodOpacity="0.3"/>
          </filter>
        </defs>

        {/* 3D 아이소메트릭 평면 */}
        <polygon
          points="50,90 350,10 650,90 350,170"
          fill="url(#overlay-plane-grad)"
          stroke="#06b6d4"
          strokeWidth="2"
          strokeDasharray="10,5"
          filter="url(#plane-shadow)"
          opacity="0.9"
        >
          <animate attributeName="stroke-dashoffset" values="0;30" dur="3s" repeatCount="indefinite" />
        </polygon>

        {/* 평면 위 그리드 라인들 */}
        <g stroke="#06b6d4" strokeWidth="0.5" opacity="0.3">
          <line x1="110" y1="70" x2="410" y2="150" />
          <line x1="170" y1="50" x2="470" y2="130" />
          <line x1="230" y1="30" x2="530" y2="110" />
          <line x1="290" y1="50" x2="590" y2="130" />

          <line x1="150" y1="30" x2="150" y2="150" transform="skewY(-23)" />
          <line x1="250" y1="30" x2="250" y2="150" transform="skewY(-23)" />
          <line x1="350" y1="30" x2="350" y2="150" transform="skewY(-23)" />
          <line x1="450" y1="30" x2="450" y2="150" transform="skewY(-23)" />
        </g>

        {/* 레이블 */}
        <text x="350" y="95" textAnchor="middle" fontSize="14" fill="#0891b2" fontWeight="bold" opacity="0.6">
          OVERLAY NETWORK
        </text>
      </svg>
    </div>
  );
}

// 3D 언더레이 평면 노드
function UnderlayPlaneNode({ data }: NodeProps<Node<CustomNodeData>>) {
  return (
    <div style={{ width: 800, height: 200, pointerEvents: 'none' }}>
      <svg width="100%" height="100%" viewBox="0 0 800 200">
        <defs>
          <linearGradient id="underlay-plane-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.06" />
            <stop offset="50%" stopColor="#059669" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.04" />
          </linearGradient>
        </defs>

        {/* 3D 아이소메트릭 평면 */}
        <polygon
          points="50,100 400,15 750,100 400,185"
          fill="url(#underlay-plane-grad)"
          stroke="#10b981"
          strokeWidth="1.5"
          opacity="0.8"
        />

        {/* 평면 위 그리드 */}
        <g stroke="#10b981" strokeWidth="0.3" opacity="0.2">
          <line x1="125" y1="75" x2="475" y2="160" />
          <line x1="200" y1="50" x2="550" y2="135" />
          <line x1="275" y1="25" x2="625" y2="110" />
          <line x1="350" y1="50" x2="700" y2="135" />
        </g>

        {/* 레이블 */}
        <text x="400" y="105" textAnchor="middle" fontSize="12" fill="#059669" fontWeight="bold" opacity="0.5">
          UNDERLAY NETWORK
        </text>
      </svg>
    </div>
  );
}

// VxLAN Overlay Tunnel Node (가상 터널 표시 - 3D 스타일)
function VxlanTunnelNode({ data, selected }: NodeProps<Node<CustomNodeData>>) {
  const vxlanColor = data.vxlan ? VXLAN_COLORS[data.vxlan] || '#06b6d4' : '#06b6d4';

  return (
    <div
      className={cn(
        'relative cursor-pointer transition-transform duration-200',
        selected && 'scale-105'
      )}
      style={{ width: 160, height: 70 }}
    >
      <Handle type="target" position={Position.Top} className="!bg-transparent !border-0 !w-6 !h-6 !top-0" />
      <Handle type="source" position={Position.Bottom} className="!bg-transparent !border-0 !w-6 !h-6 !bottom-0" />
      <Handle type="target" position={Position.Left} id="left-target" className="!bg-transparent !border-0 !w-6 !h-6 !left-0" />
      <Handle type="source" position={Position.Right} id="right-source" className="!bg-transparent !border-0 !w-6 !h-6 !right-0" />

      <svg
        width="100%"
        height="100%"
        viewBox="0 0 160 70"
        style={{ filter: 'drop-shadow(3px 6px 10px rgba(6,182,212,0.4))' }}
      >
        <defs>
          <linearGradient id={`cloud-grad-${data.vxlan}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={vxlanColor} stopOpacity="0.9" />
            <stop offset="100%" stopColor={vxlanColor} stopOpacity="0.5" />
          </linearGradient>
        </defs>

        {/* 3D 클라우드/캡슐 형태 - 상단 */}
        <ellipse cx="80" cy="25" rx="70" ry="20" fill={`url(#cloud-grad-${data.vxlan})`} />

        {/* 3D 효과 - 측면 */}
        <path
          d={`M 10,25 L 10,40 Q 80,65 150,40 L 150,25`}
          fill={vxlanColor}
          opacity="0.6"
        />

        {/* 하단 타원 */}
        <ellipse cx="80" cy="40" rx="70" ry="18" fill={vxlanColor} opacity="0.3" />

        {/* 빛나는 효과 */}
        <ellipse cx="80" cy="22" rx="50" ry="12" fill="white" opacity="0.3" />

        {/* VNI 텍스트 */}
        <text x="80" y="30" textAnchor="middle" fontSize="11" fill="white" fontWeight="bold">
          VNI {data.vxlan}
        </text>

        {/* 애니메이션 링 */}
        <ellipse cx="80" cy="25" rx="65" ry="18" fill="none" stroke="white" strokeWidth="1" opacity="0.5">
          <animate attributeName="rx" values="65;70;65" dur="2s" repeatCount="indefinite" />
          <animate attributeName="opacity" values="0.5;0.2;0.5" dur="2s" repeatCount="indefinite" />
        </ellipse>
      </svg>

      {/* Label */}
      <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap">
        <span className="text-[10px] font-bold text-white bg-gradient-to-r from-cyan-500 to-cyan-600 px-2 py-0.5 rounded-full shadow-lg">
          {data.label}
        </span>
      </div>
    </div>
  );
}

// VxLAN VTEP Node (터널 엔드포인트 - 3D 실린더 스타일)
function VtepNode({ data, selected }: NodeProps<Node<CustomNodeData>>) {
  const vxlanColor = data.vxlan ? VXLAN_COLORS[data.vxlan] || '#06b6d4' : '#06b6d4';

  return (
    <div
      className={cn(
        'relative cursor-pointer transition-transform duration-200',
        selected && 'scale-105'
      )}
      style={{ width: 70, height: 90 }}
    >
      <Handle type="target" position={Position.Top} className="!bg-transparent !border-0 !w-6 !h-6 !top-0" />
      <Handle type="source" position={Position.Bottom} className="!bg-transparent !border-0 !w-6 !h-6 !bottom-0" />
      <Handle type="target" position={Position.Left} id="left-target" className="!bg-transparent !border-0 !w-6 !h-6 !left-0" />
      <Handle type="source" position={Position.Right} id="right-source" className="!bg-transparent !border-0 !w-6 !h-6 !right-0" />

      <svg
        width="100%"
        height="100%"
        viewBox="0 0 70 90"
        style={{ filter: 'drop-shadow(3px 5px 8px rgba(6,182,212,0.35))' }}
      >
        <defs>
          <linearGradient id={`vtep-cyl-${data.label}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={vxlanColor} stopOpacity="0.7" />
            <stop offset="50%" stopColor={vxlanColor} stopOpacity="1" />
            <stop offset="100%" stopColor={vxlanColor} stopOpacity="0.5" />
          </linearGradient>
        </defs>

        {/* 3D 실린더 - 상단 타원 */}
        <ellipse cx="35" cy="18" rx="28" ry="12" fill={vxlanColor} />

        {/* 3D 실린더 - 측면 */}
        <rect x="7" y="18" width="56" height="45" fill={`url(#vtep-cyl-${data.label})`} />

        {/* 3D 실린더 - 하단 타원 */}
        <ellipse cx="35" cy="63" rx="28" ry="12" fill={vxlanColor} opacity="0.6" />

        {/* 상단 하이라이트 */}
        <ellipse cx="35" cy="18" rx="20" ry="8" fill="white" opacity="0.4" />

        {/* 측면 하이라이트 */}
        <rect x="12" y="22" width="8" height="38" fill="white" opacity="0.2" rx="4" />

        {/* VTEP 아이콘 - 화살표 */}
        <path d="M 25,35 L 35,28 L 45,35 L 40,35 L 40,50 L 30,50 L 30,35 Z" fill="white" opacity="0.9" />

        {/* 상태 표시등 */}
        <circle cx="35" cy="58" r="4" fill={data.status === 'active' ? '#22c55e' : '#ef4444'}>
          <animate attributeName="opacity" values="1;0.4;1" dur="1.5s" repeatCount="indefinite" />
        </circle>
      </svg>

      {/* Label */}
      <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap">
        <span className="text-[9px] font-bold text-white px-1.5 py-0.5 rounded shadow-md" style={{ backgroundColor: vxlanColor }}>
          {data.label}
        </span>
      </div>
    </div>
  );
}

// 계층 연결선 노드 (오버레이-언더레이 연결 표시)
function LayerConnectorNode({ data }: NodeProps<Node<CustomNodeData>>) {
  return (
    <div style={{ width: 40, height: 100, pointerEvents: 'none' }}>
      <svg width="100%" height="100%" viewBox="0 0 40 100">
        <defs>
          <linearGradient id="connector-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#06b6d4" />
            <stop offset="100%" stopColor="#10b981" />
          </linearGradient>
        </defs>
        {/* 점선 연결선 */}
        <line x1="20" y1="0" x2="20" y2="100" stroke="url(#connector-grad)" strokeWidth="3" strokeDasharray="8,6">
          <animate attributeName="stroke-dashoffset" values="0;-28" dur="1s" repeatCount="indefinite" />
        </line>
        {/* 연결 포인트 */}
        <circle cx="20" cy="5" r="5" fill="#06b6d4" />
        <circle cx="20" cy="95" r="5" fill="#10b981" />
      </svg>
    </div>
  );
}

// Node Types
const nodeTypes = {
  switch: SwitchNode,
  server: ServerNode,
  storage: StorageNode,
  desktop: DesktopNode,
  laptop: LaptopNode,
  phone: PhoneNode,
  tablet: TabletNode,
  printer: PrinterNode,
  vxlanTunnel: VxlanTunnelNode,
  vtep: VtepNode,
  overlayPlane: OverlayPlaneNode,
  underlayPlane: UnderlayPlaneNode,
  layerConnector: LayerConnectorNode,
};

// Custom Edge Data
interface CustomEdgeData extends Record<string, unknown> {
  type: 'physical' | 'vlan' | 'vxlan';
  vlanId?: number;
  vni?: number;
}

// Initial topology data - 3D 계층 구조
const initialNodes: Node<CustomNodeData>[] = [
  // ===== 배경 평면 (가장 뒤에 배치) =====
  { id: 'overlay-plane', type: 'overlayPlane', position: { x: 0, y: -20 }, data: { label: 'Overlay Plane', brand: 'generic', status: 'active', layer: 'overlay' }, zIndex: -10, selectable: false, draggable: false },
  { id: 'underlay-plane', type: 'underlayPlane', position: { x: -50, y: 280 }, data: { label: 'Underlay Plane', brand: 'generic', status: 'active', layer: 'underlay' }, zIndex: -10, selectable: false, draggable: false },

  // ===== OVERLAY NETWORK (가상 계층 - 상단 플로팅) =====
  // VxLAN Tunnels (클라우드 형태)
  { id: 'vxlan-tunnel-5000', type: 'vxlanTunnel', position: { x: 120, y: 15 }, data: { label: 'VxLAN 5000', brand: 'generic', status: 'active', vxlan: 5000, layer: 'overlay' }, zIndex: 10 },
  { id: 'vxlan-tunnel-5100', type: 'vxlanTunnel', position: { x: 420, y: 15 }, data: { label: 'VxLAN 5100', brand: 'generic', status: 'active', vxlan: 5100, layer: 'overlay' }, zIndex: 10 },

  // VTEPs (3D 실린더)
  { id: 'vtep-1', type: 'vtep', position: { x: 80, y: 95 }, data: { label: 'VTEP-1', brand: 'generic', status: 'active', vxlan: 5000, layer: 'overlay' }, zIndex: 10 },
  { id: 'vtep-2', type: 'vtep', position: { x: 180, y: 95 }, data: { label: 'VTEP-2', brand: 'generic', status: 'active', vxlan: 5000, layer: 'overlay' }, zIndex: 10 },
  { id: 'vtep-3', type: 'vtep', position: { x: 280, y: 95 }, data: { label: 'VTEP-3', brand: 'generic', status: 'active', vxlan: 5000, layer: 'overlay' }, zIndex: 10 },
  { id: 'vtep-4', type: 'vtep', position: { x: 430, y: 95 }, data: { label: 'VTEP-4', brand: 'generic', status: 'active', vxlan: 5100, layer: 'overlay' }, zIndex: 10 },
  { id: 'vtep-5', type: 'vtep', position: { x: 530, y: 95 }, data: { label: 'VTEP-5', brand: 'generic', status: 'active', vxlan: 5100, layer: 'overlay' }, zIndex: 10 },

  // ===== UNDERLAY NETWORK (물리 계층 - 하단) =====
  // Spine switches
  { id: 'spine-1', type: 'switch', position: { x: 130, y: 310 }, data: { label: 'Spine-1', role: 'spine', brand: 'dell', status: 'active', vxlan: 5000, layer: 'underlay' }, zIndex: 5 },
  { id: 'spine-2', type: 'switch', position: { x: 430, y: 310 }, data: { label: 'Spine-2', role: 'spine', brand: 'dell', status: 'active', vxlan: 5100, layer: 'underlay' }, zIndex: 5 },

  // Leaf switches
  { id: 'leaf-1', type: 'switch', position: { x: 30, y: 430 }, data: { label: 'Leaf-1', role: 'leaf', brand: 'dell', status: 'active', vlan: 100, layer: 'underlay' }, zIndex: 5 },
  { id: 'leaf-2', type: 'switch', position: { x: 170, y: 430 }, data: { label: 'Leaf-2', role: 'leaf', brand: 'dell', status: 'active', vlan: 100, layer: 'underlay' }, zIndex: 5 },
  { id: 'leaf-3', type: 'switch', position: { x: 370, y: 430 }, data: { label: 'Leaf-3', role: 'leaf', brand: 'dell', status: 'active', vlan: 200, layer: 'underlay' }, zIndex: 5 },
  { id: 'leaf-4', type: 'switch', position: { x: 510, y: 430 }, data: { label: 'Leaf-4', role: 'leaf', brand: 'dell', status: 'warning', vlan: 200, layer: 'underlay' }, zIndex: 5 },

  // ===== 사용자 장치들 (End Devices) =====
  // VLAN 100 - 사무실 A
  { id: 'desktop-1', type: 'desktop', position: { x: 5, y: 555 }, data: { label: 'PC-01', brand: 'generic', status: 'active', vlan: 100, layer: 'underlay' }, zIndex: 5 },
  { id: 'laptop-1', type: 'laptop', position: { x: 80, y: 560 }, data: { label: 'Laptop-01', brand: 'generic', status: 'active', vlan: 100, layer: 'underlay' }, zIndex: 5 },
  { id: 'phone-1', type: 'phone', position: { x: 150, y: 555 }, data: { label: 'Phone-01', brand: 'generic', status: 'active', vlan: 100, layer: 'underlay' }, zIndex: 5 },
  { id: 'printer-1', type: 'printer', position: { x: 190, y: 560 }, data: { label: 'Printer-01', brand: 'generic', status: 'active', vlan: 100, layer: 'underlay' }, zIndex: 5 },

  // VLAN 100 - 사무실 B
  { id: 'desktop-2', type: 'desktop', position: { x: 5, y: 640 }, data: { label: 'PC-02', brand: 'generic', status: 'active', vlan: 100, layer: 'underlay' }, zIndex: 5 },
  { id: 'laptop-2', type: 'laptop', position: { x: 80, y: 645 }, data: { label: 'Laptop-02', brand: 'generic', status: 'warning', vlan: 100, layer: 'underlay' }, zIndex: 5 },
  { id: 'tablet-1', type: 'tablet', position: { x: 155, y: 640 }, data: { label: 'Tablet-01', brand: 'generic', status: 'active', vlan: 100, layer: 'underlay' }, zIndex: 5 },

  // VLAN 200 - 사무실 C
  { id: 'desktop-3', type: 'desktop', position: { x: 350, y: 555 }, data: { label: 'PC-03', brand: 'generic', status: 'active', vlan: 200, layer: 'underlay' }, zIndex: 5 },
  { id: 'laptop-3', type: 'laptop', position: { x: 425, y: 560 }, data: { label: 'Laptop-03', brand: 'generic', status: 'active', vlan: 200, layer: 'underlay' }, zIndex: 5 },
  { id: 'phone-2', type: 'phone', position: { x: 495, y: 555 }, data: { label: 'Phone-02', brand: 'generic', status: 'active', vlan: 200, layer: 'underlay' }, zIndex: 5 },
  { id: 'tablet-2', type: 'tablet', position: { x: 535, y: 550 }, data: { label: 'Tablet-02', brand: 'generic', status: 'active', vlan: 200, layer: 'underlay' }, zIndex: 5 },

  // VLAN 200 - 사무실 D
  { id: 'desktop-4', type: 'desktop', position: { x: 350, y: 640 }, data: { label: 'PC-04', brand: 'generic', status: 'active', vlan: 200, layer: 'underlay' }, zIndex: 5 },
  { id: 'laptop-4', type: 'laptop', position: { x: 425, y: 645 }, data: { label: 'Laptop-04', brand: 'generic', status: 'error', vlan: 200, layer: 'underlay' }, zIndex: 5 },
  { id: 'phone-3', type: 'phone', position: { x: 495, y: 640 }, data: { label: 'Phone-03', brand: 'generic', status: 'active', vlan: 200, layer: 'underlay' }, zIndex: 5 },
  { id: 'printer-2', type: 'printer', position: { x: 535, y: 640 }, data: { label: 'Printer-02', brand: 'generic', status: 'warning', vlan: 200, layer: 'underlay' }, zIndex: 5 },

  // 서버 (데이터센터)
  { id: 'server-1', type: 'server', position: { x: 650, y: 430 }, data: { label: 'Server-1', brand: 'samsung', status: 'active', layer: 'underlay' }, zIndex: 5 },
  { id: 'server-2', type: 'server', position: { x: 750, y: 430 }, data: { label: 'Server-2', brand: 'samsung', status: 'active', layer: 'underlay' }, zIndex: 5 },

  // Storage
  { id: 'storage-1', type: 'storage', position: { x: 700, y: 530 }, data: { label: 'Storage-1', brand: 'samsung', status: 'active', layer: 'underlay' }, zIndex: 5 },
];

const initialEdges: Edge<CustomEdgeData>[] = [
  // ===== OVERLAY CONNECTIONS (VxLAN 터널 연결 - 상단 계층) =====
  // VxLAN Tunnel to VTEPs (수직 연결)
  { id: 'e-tunnel5000-vtep1', source: 'vxlan-tunnel-5000', target: 'vtep-1', animated: true, style: { stroke: VXLAN_COLORS[5000], strokeWidth: 3 }, data: { type: 'vxlan', vni: 5000 } },
  { id: 'e-tunnel5000-vtep2', source: 'vxlan-tunnel-5000', target: 'vtep-2', animated: true, style: { stroke: VXLAN_COLORS[5000], strokeWidth: 3 }, data: { type: 'vxlan', vni: 5000 } },
  { id: 'e-tunnel5000-vtep3', source: 'vxlan-tunnel-5000', target: 'vtep-3', animated: true, style: { stroke: VXLAN_COLORS[5000], strokeWidth: 3 }, data: { type: 'vxlan', vni: 5000 } },
  { id: 'e-tunnel5100-vtep4', source: 'vxlan-tunnel-5100', target: 'vtep-4', animated: true, style: { stroke: VXLAN_COLORS[5100], strokeWidth: 3 }, data: { type: 'vxlan', vni: 5100 } },
  { id: 'e-tunnel5100-vtep5', source: 'vxlan-tunnel-5100', target: 'vtep-5', animated: true, style: { stroke: VXLAN_COLORS[5100], strokeWidth: 3 }, data: { type: 'vxlan', vni: 5100 } },

  // VTEP to VTEP 연결 (같은 VNI 내)
  { id: 'e-vtep1-vtep2', source: 'vtep-1', target: 'vtep-2', sourceHandle: 'right-source', targetHandle: 'left-target', animated: true, style: { stroke: VXLAN_COLORS[5000], strokeWidth: 2, strokeDasharray: '5,3' }, data: { type: 'vxlan', vni: 5000 } },
  { id: 'e-vtep2-vtep3', source: 'vtep-2', target: 'vtep-3', sourceHandle: 'right-source', targetHandle: 'left-target', animated: true, style: { stroke: VXLAN_COLORS[5000], strokeWidth: 2, strokeDasharray: '5,3' }, data: { type: 'vxlan', vni: 5000 } },
  { id: 'e-vtep4-vtep5', source: 'vtep-4', target: 'vtep-5', sourceHandle: 'right-source', targetHandle: 'left-target', animated: true, style: { stroke: VXLAN_COLORS[5100], strokeWidth: 2, strokeDasharray: '5,3' }, data: { type: 'vxlan', vni: 5100 } },

  // ===== OVERLAY → UNDERLAY 연결 (계층 간 연결) =====
  // VTEP to Spine (Overlay to Underlay mapping - 수직 점선)
  { id: 'e-vtep1-spine1', source: 'vtep-1', target: 'spine-1', style: { stroke: '#0ea5e9', strokeWidth: 2, strokeDasharray: '8,8' }, data: { type: 'vxlan', vni: 5000 } },
  { id: 'e-vtep2-spine1', source: 'vtep-2', target: 'spine-1', style: { stroke: '#0ea5e9', strokeWidth: 2, strokeDasharray: '8,8' }, data: { type: 'vxlan', vni: 5000 } },
  { id: 'e-vtep3-spine1', source: 'vtep-3', target: 'spine-1', style: { stroke: '#0ea5e9', strokeWidth: 2, strokeDasharray: '8,8' }, data: { type: 'vxlan', vni: 5000 } },
  { id: 'e-vtep4-spine2', source: 'vtep-4', target: 'spine-2', style: { stroke: '#10b981', strokeWidth: 2, strokeDasharray: '8,8' }, data: { type: 'vxlan', vni: 5100 } },
  { id: 'e-vtep5-spine2', source: 'vtep-5', target: 'spine-2', style: { stroke: '#10b981', strokeWidth: 2, strokeDasharray: '8,8' }, data: { type: 'vxlan', vni: 5100 } },

  // ===== UNDERLAY CONNECTIONS (물리적 연결 - 하단 계층) =====
  // Spine to Spine (백본)
  { id: 'e-spine-1-2', source: 'spine-1', target: 'spine-2', sourceHandle: 'right-source', targetHandle: 'left-target', animated: true, style: { stroke: '#86efac', strokeWidth: 4 }, data: { type: 'physical' } },

  // Spine to Leaf
  { id: 'e-spine1-leaf1', source: 'spine-1', target: 'leaf-1', style: { stroke: '#86efac', strokeWidth: 2.5 }, data: { type: 'physical' } },
  { id: 'e-spine1-leaf2', source: 'spine-1', target: 'leaf-2', style: { stroke: '#86efac', strokeWidth: 2.5 }, data: { type: 'physical' } },
  { id: 'e-spine2-leaf3', source: 'spine-2', target: 'leaf-3', style: { stroke: '#86efac', strokeWidth: 2.5 }, data: { type: 'physical' } },
  { id: 'e-spine2-leaf4', source: 'spine-2', target: 'leaf-4', style: { stroke: '#86efac', strokeWidth: 2.5 }, data: { type: 'physical' } },

  // ===== VLAN 100 사용자 장치 연결 =====
  // Leaf-1 연결 (사무실 A)
  { id: 'e-leaf1-desktop1', source: 'leaf-1', target: 'desktop-1', style: { stroke: VLAN_COLORS[100], strokeWidth: 1.5 }, data: { type: 'vlan', vlanId: 100 } },
  { id: 'e-leaf1-laptop1', source: 'leaf-1', target: 'laptop-1', style: { stroke: VLAN_COLORS[100], strokeWidth: 1.5 }, data: { type: 'vlan', vlanId: 100 } },
  { id: 'e-leaf1-phone1', source: 'leaf-1', target: 'phone-1', style: { stroke: VLAN_COLORS[100], strokeWidth: 1.5, strokeDasharray: '4,2' }, data: { type: 'vlan', vlanId: 100 } },
  { id: 'e-leaf1-printer1', source: 'leaf-1', target: 'printer-1', style: { stroke: VLAN_COLORS[100], strokeWidth: 1.5 }, data: { type: 'vlan', vlanId: 100 } },

  // Leaf-2 연결 (사무실 B)
  { id: 'e-leaf2-desktop2', source: 'leaf-2', target: 'desktop-2', style: { stroke: VLAN_COLORS[100], strokeWidth: 1.5 }, data: { type: 'vlan', vlanId: 100 } },
  { id: 'e-leaf2-laptop2', source: 'leaf-2', target: 'laptop-2', style: { stroke: VLAN_COLORS[100], strokeWidth: 1.5 }, data: { type: 'vlan', vlanId: 100 } },
  { id: 'e-leaf2-tablet1', source: 'leaf-2', target: 'tablet-1', style: { stroke: VLAN_COLORS[100], strokeWidth: 1.5, strokeDasharray: '4,2' }, data: { type: 'vlan', vlanId: 100 } },

  // ===== VLAN 200 사용자 장치 연결 =====
  // Leaf-3 연결 (사무실 C)
  { id: 'e-leaf3-desktop3', source: 'leaf-3', target: 'desktop-3', style: { stroke: VLAN_COLORS[200], strokeWidth: 1.5 }, data: { type: 'vlan', vlanId: 200 } },
  { id: 'e-leaf3-laptop3', source: 'leaf-3', target: 'laptop-3', style: { stroke: VLAN_COLORS[200], strokeWidth: 1.5 }, data: { type: 'vlan', vlanId: 200 } },
  { id: 'e-leaf3-phone2', source: 'leaf-3', target: 'phone-2', style: { stroke: VLAN_COLORS[200], strokeWidth: 1.5, strokeDasharray: '4,2' }, data: { type: 'vlan', vlanId: 200 } },
  { id: 'e-leaf3-tablet2', source: 'leaf-3', target: 'tablet-2', style: { stroke: VLAN_COLORS[200], strokeWidth: 1.5, strokeDasharray: '4,2' }, data: { type: 'vlan', vlanId: 200 } },

  // Leaf-4 연결 (사무실 D)
  { id: 'e-leaf4-desktop4', source: 'leaf-4', target: 'desktop-4', style: { stroke: VLAN_COLORS[200], strokeWidth: 1.5 }, data: { type: 'vlan', vlanId: 200 } },
  { id: 'e-leaf4-laptop4', source: 'leaf-4', target: 'laptop-4', style: { stroke: VLAN_COLORS[200], strokeWidth: 1.5 }, data: { type: 'vlan', vlanId: 200 } },
  { id: 'e-leaf4-phone3', source: 'leaf-4', target: 'phone-3', style: { stroke: VLAN_COLORS[200], strokeWidth: 1.5, strokeDasharray: '4,2' }, data: { type: 'vlan', vlanId: 200 } },
  { id: 'e-leaf4-printer2', source: 'leaf-4', target: 'printer-2', style: { stroke: VLAN_COLORS[200], strokeWidth: 1.5 }, data: { type: 'vlan', vlanId: 200 } },

  // ===== 서버 및 스토리지 연결 =====
  { id: 'e-spine2-server1', source: 'spine-2', target: 'server-1', style: { stroke: '#a78bfa', strokeWidth: 2.5 }, data: { type: 'physical' } },
  { id: 'e-spine2-server2', source: 'spine-2', target: 'server-2', style: { stroke: '#a78bfa', strokeWidth: 2.5 }, data: { type: 'physical' } },
  { id: 'e-server1-storage', source: 'server-1', target: 'storage-1', style: { stroke: '#f59e0b', strokeWidth: 2 }, data: { type: 'physical' } },
  { id: 'e-server2-storage', source: 'server-2', target: 'storage-1', style: { stroke: '#f59e0b', strokeWidth: 2 }, data: { type: 'physical' } },
];

// Main Editor Component
function IsometricTopologyEditorInner() {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [editorMode, setEditorMode] = useState<EditorMode>('select');
  const [selectedNode, setSelectedNode] = useState<Node<CustomNodeData> | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<Edge<CustomEdgeData> | null>(null);
  const [showTrafficAnimation, setShowTrafficAnimation] = useState(true);
  const [showVlanFilter, setShowVlanFilter] = useState(false);
  const [selectedVlans, setSelectedVlans] = useState<number[]>([100, 200, 300]);
  const [selectedVxlans, setSelectedVxlans] = useState<number[]>([5000, 5100, 5200]);
  const [nodeToAdd, setNodeToAdd] = useState<'switch' | 'server' | 'storage'>('switch');
  const [history, setHistory] = useState<{ nodes: Node<CustomNodeData>[]; edges: Edge<CustomEdgeData>[] }[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [showNodeModal, setShowNodeModal] = useState(false);
  const [showEdgeModal, setShowEdgeModal] = useState(false);
  const [pendingConnection, setPendingConnection] = useState<string | null>(null);
  const [viewLayer, setViewLayer] = useState<ViewLayer>('all'); // 오버레이/언더레이 뷰
  const [showOverlayPanel, setShowOverlayPanel] = useState(true); // 오버레이 패널 표시
  const reactFlowInstance = useReactFlow();

  const saveHistory = useCallback(() => {
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push({ nodes: [...nodes], edges: [...edges] });
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
  }, [nodes, edges, history, historyIndex]);

  const handleUndo = useCallback(() => {
    if (historyIndex > 0) {
      const prevState = history[historyIndex - 1];
      setNodes(prevState.nodes);
      setEdges(prevState.edges);
      setHistoryIndex(historyIndex - 1);
    }
  }, [history, historyIndex, setNodes, setEdges]);

  const handleRedo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      const nextState = history[historyIndex + 1];
      setNodes(nextState.nodes);
      setEdges(nextState.edges);
      setHistoryIndex(historyIndex + 1);
    }
  }, [history, historyIndex, setNodes, setEdges]);

  const onNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node<CustomNodeData>) => {
      if (editorMode === 'delete') {
        saveHistory();
        setNodes((nds) => nds.filter((n) => n.id !== node.id));
        setEdges((eds) => eds.filter((e) => e.source !== node.id && e.target !== node.id));
      } else if (editorMode === 'add-link') {
        if (pendingConnection === null) {
          setPendingConnection(node.id);
        } else if (pendingConnection !== node.id) {
          saveHistory();
          const newEdge: Edge<CustomEdgeData> = {
            id: `e-${pendingConnection}-${node.id}`,
            source: pendingConnection,
            target: node.id,
            style: { stroke: '#86efac', strokeWidth: 2 },
            data: { type: 'physical' },
          };
          setEdges((eds) => [...eds, newEdge]);
          setPendingConnection(null);
        }
      } else if (editorMode === 'edit') {
        setSelectedNode(node);
        setShowNodeModal(true);
      } else {
        setSelectedNode(node);
      }
    },
    [editorMode, pendingConnection, saveHistory, setNodes, setEdges]
  );

  const onEdgeClick = useCallback(
    (_event: React.MouseEvent, edge: Edge<CustomEdgeData>) => {
      if (editorMode === 'delete') {
        saveHistory();
        setEdges((eds) => eds.filter((e) => e.id !== edge.id));
      } else if (editorMode === 'edit') {
        setSelectedEdge(edge);
        setShowEdgeModal(true);
      } else {
        setSelectedEdge(edge);
      }
    },
    [editorMode, saveHistory, setEdges]
  );

  const onPaneClick = useCallback(
    (event: React.MouseEvent) => {
      if (editorMode === 'add-node') {
        const position = reactFlowInstance.screenToFlowPosition({
          x: event.clientX,
          y: event.clientY,
        });

        saveHistory();
        const newNode: Node<CustomNodeData> = {
          id: `${nodeToAdd}-${Date.now()}`,
          type: nodeToAdd,
          position,
          data: {
            label: `New ${nodeToAdd}`,
            brand: nodeToAdd === 'switch' ? 'dell' : 'samsung',
            status: 'active',
            role: nodeToAdd === 'switch' ? 'leaf' : undefined,
          },
        };
        setNodes((nds) => [...nds, newNode]);
      }
      setPendingConnection(null);
    },
    [editorMode, nodeToAdd, reactFlowInstance, saveHistory, setNodes]
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      saveHistory();
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            style: { stroke: '#86efac', strokeWidth: 2 },
            data: { type: 'physical' },
          },
          eds
        )
      );
    },
    [saveHistory, setEdges]
  );

  const updateNode = useCallback(
    (nodeId: string, updates: CustomNodeData) => {
      saveHistory();
      setNodes((nds) =>
        nds.map((n) =>
          n.id === nodeId ? { ...n, data: updates } : n
        )
      );
      setShowNodeModal(false);
    },
    [saveHistory, setNodes]
  );

  const updateEdge = useCallback(
    (edgeId: string, updates: Edge<CustomEdgeData>) => {
      saveHistory();
      setEdges((eds) =>
        eds.map((e) => (e.id === edgeId ? updates : e))
      );
      setShowEdgeModal(false);
    },
    [saveHistory, setEdges]
  );

  // 레이어별 노드 필터링
  const filteredNodes = useMemo(() => {
    if (viewLayer === 'all') return nodes;

    return nodes.map((node) => {
      const nodeLayer = node.data?.layer;
      if (viewLayer === 'overlay' && nodeLayer === 'underlay') {
        return { ...node, style: { ...node.style, opacity: 0.25 } };
      }
      if (viewLayer === 'underlay' && nodeLayer === 'overlay') {
        return { ...node, style: { ...node.style, opacity: 0.25 } };
      }
      return { ...node, style: { ...node.style, opacity: 1 } };
    });
  }, [nodes, viewLayer]);

  // 레이어별 엣지 필터링
  const filteredEdges = useMemo(() => {
    let filtered = edges;

    // 레이어 필터링
    if (viewLayer !== 'all') {
      const overlayNodeIds = new Set(
        nodes.filter((n) => n.data?.layer === 'overlay').map((n) => n.id)
      );
      const underlayNodeIds = new Set(
        nodes.filter((n) => n.data?.layer === 'underlay').map((n) => n.id)
      );

      filtered = filtered.map((edge) => {
        const sourceIsOverlay = overlayNodeIds.has(edge.source);
        const targetIsOverlay = overlayNodeIds.has(edge.target);
        const sourceIsUnderlay = underlayNodeIds.has(edge.source);
        const targetIsUnderlay = underlayNodeIds.has(edge.target);

        // 오버레이-언더레이 연결선 (VTEP to Spine)
        const isCrossLayerEdge = (sourceIsOverlay && targetIsUnderlay) || (sourceIsUnderlay && targetIsOverlay);

        if (viewLayer === 'overlay') {
          if (sourceIsUnderlay && targetIsUnderlay) {
            return { ...edge, style: { ...edge.style, opacity: 0.15 } };
          }
          if (isCrossLayerEdge) {
            return { ...edge, style: { ...edge.style, opacity: 0.5 } };
          }
        }

        if (viewLayer === 'underlay') {
          if (sourceIsOverlay && targetIsOverlay) {
            return { ...edge, style: { ...edge.style, opacity: 0.15 } };
          }
          if (isCrossLayerEdge) {
            return { ...edge, style: { ...edge.style, opacity: 0.5 } };
          }
        }

        return { ...edge, style: { ...edge.style, opacity: 1 } };
      });
    }

    // VLAN/VxLAN 필터링
    if (showVlanFilter) {
      filtered = filtered.filter((edge) => {
        if (edge.data?.type === 'vlan' && edge.data?.vlanId) {
          return selectedVlans.includes(edge.data.vlanId);
        }
        if (edge.data?.type === 'vxlan' && edge.data?.vni) {
          return selectedVxlans.includes(edge.data.vni);
        }
        return true;
      });
    }

    return filtered;
  }, [edges, nodes, viewLayer, showVlanFilter, selectedVlans, selectedVxlans]);

  const animatedEdges = useMemo(() => {
    if (!showTrafficAnimation) return filteredEdges;
    return filteredEdges.map((edge) => ({
      ...edge,
      animated: edge.data?.type === 'vxlan' || Math.random() > 0.6,
    }));
  }, [filteredEdges, showTrafficAnimation]);

  const handleExport = useCallback(() => {
    const data = { nodes, edges };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'topology.json';
    a.click();
    URL.revokeObjectURL(url);
  }, [nodes, edges]);

  const handleImport = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = JSON.parse(e.target?.result as string);
          saveHistory();
          setNodes(data.nodes);
          setEdges(data.edges);
        } catch (err) {
          console.error('Failed to import topology:', err);
        }
      };
      reader.readAsText(file);
    }
  }, [saveHistory, setNodes, setEdges]);

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-4 py-2 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center gap-1">
          {[
            { mode: 'select' as EditorMode, icon: MousePointer, title: '선택', color: 'blue' },
            { mode: 'add-node' as EditorMode, icon: Plus, title: '노드 추가', color: 'blue' },
            { mode: 'add-link' as EditorMode, icon: Link2, title: '연결 추가', color: 'blue' },
            { mode: 'edit' as EditorMode, icon: Edit3, title: '편집', color: 'blue' },
            { mode: 'delete' as EditorMode, icon: Trash2, title: '삭제', color: 'red' },
          ].map(({ mode, icon: Icon, title, color }) => (
            <button
              key={mode}
              onClick={() => setEditorMode(mode)}
              className={cn(
                'p-2 rounded-lg transition-all',
                editorMode === mode
                  ? color === 'red'
                    ? 'bg-red-100 dark:bg-red-900/50 text-red-600 dark:text-red-400'
                    : 'bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-400'
                  : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 dark:text-gray-400'
              )}
              title={title}
            >
              <Icon className="w-4 h-4" />
            </button>
          ))}

          <div className="w-px h-5 bg-gray-300 dark:bg-gray-600 mx-2" />

          {editorMode === 'add-node' && (
            <select
              value={nodeToAdd}
              onChange={(e) => setNodeToAdd(e.target.value as 'switch' | 'server' | 'storage')}
              className="px-2 py-1 text-xs rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200"
            >
              <option value="switch">스위치</option>
              <option value="server">서버</option>
              <option value="storage">스토리지</option>
            </select>
          )}

          <button onClick={handleUndo} disabled={historyIndex <= 0} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 disabled:opacity-30" title="실행 취소">
            <Undo className="w-4 h-4" />
          </button>
          <button onClick={handleRedo} disabled={historyIndex >= history.length - 1} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 disabled:opacity-30" title="다시 실행">
            <Redo className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          {/* 레이어 뷰 토글 */}
          <div className="flex items-center bg-gray-100 dark:bg-gray-700 rounded-lg p-0.5 mr-2">
            <button
              onClick={() => setViewLayer('all')}
              className={cn(
                'px-2.5 py-1 text-[10px] font-medium rounded-md transition-all',
                viewLayer === 'all'
                  ? 'bg-white dark:bg-gray-600 text-gray-800 dark:text-white shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
              )}
              title="전체 보기"
            >
              전체
            </button>
            <button
              onClick={() => setViewLayer('overlay')}
              className={cn(
                'px-2.5 py-1 text-[10px] font-medium rounded-md transition-all',
                viewLayer === 'overlay'
                  ? 'bg-cyan-500 text-white shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 hover:text-cyan-600'
              )}
              title="오버레이 네트워크 (VxLAN)"
            >
              Overlay
            </button>
            <button
              onClick={() => setViewLayer('underlay')}
              className={cn(
                'px-2.5 py-1 text-[10px] font-medium rounded-md transition-all',
                viewLayer === 'underlay'
                  ? 'bg-emerald-500 text-white shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 hover:text-emerald-600'
              )}
              title="언더레이 네트워크 (물리)"
            >
              Underlay
            </button>
          </div>

          <button
            onClick={() => setShowOverlayPanel(!showOverlayPanel)}
            className={cn('p-2 rounded-lg transition-all', showOverlayPanel ? 'bg-cyan-100 dark:bg-cyan-900/50 text-cyan-600' : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500')}
            title="오버레이 패널"
          >
            <Layers className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-gray-300 dark:bg-gray-600 mx-1" />

          <button
            onClick={() => setShowTrafficAnimation(!showTrafficAnimation)}
            className={cn('p-2 rounded-lg transition-all', showTrafficAnimation ? 'bg-green-100 dark:bg-green-900/50 text-green-600' : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500')}
            title="트래픽 애니메이션"
          >
            {showTrafficAnimation ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
          <button
            onClick={() => setShowVlanFilter(!showVlanFilter)}
            className={cn('p-2 rounded-lg transition-all', showVlanFilter ? 'bg-purple-100 dark:bg-purple-900/50 text-purple-600' : 'hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500')}
            title="VLAN 필터"
          >
            <Filter className="w-4 h-4" />
          </button>
          <div className="w-px h-5 bg-gray-300 dark:bg-gray-600 mx-2" />
          <button onClick={handleExport} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500" title="내보내기">
            <Download className="w-4 h-4" />
          </button>
          <label className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 cursor-pointer" title="불러오기">
            <Upload className="w-4 h-4" />
            <input type="file" accept=".json" onChange={handleImport} className="hidden" />
          </label>
        </div>
      </div>

      {/* Filter Panel */}
      {showVlanFilter && (
        <div className="px-4 py-2 bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 flex items-center gap-6 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-medium text-gray-600 dark:text-gray-300">VLAN:</span>
            {Object.entries(VLAN_COLORS).map(([id, color]) => (
              <label key={id} className="flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={selectedVlans.includes(Number(id))} onChange={(e) => e.target.checked ? setSelectedVlans([...selectedVlans, Number(id)]) : setSelectedVlans(selectedVlans.filter(v => v !== Number(id)))} className="w-3 h-3" />
                <span className="px-1.5 py-0.5 rounded text-white text-[10px] font-medium" style={{ backgroundColor: color }}>{id}</span>
              </label>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-medium text-gray-600 dark:text-gray-300">VxLAN:</span>
            {Object.entries(VXLAN_COLORS).map(([id, color]) => (
              <label key={id} className="flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={selectedVxlans.includes(Number(id))} onChange={(e) => e.target.checked ? setSelectedVxlans([...selectedVxlans, Number(id)]) : setSelectedVxlans(selectedVxlans.filter(v => v !== Number(id)))} className="w-3 h-3" />
                <span className="px-1.5 py-0.5 rounded text-white text-[10px] font-medium" style={{ backgroundColor: color }}>{id}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Canvas */}
      <div className="flex-1">
        <ReactFlow
          nodes={filteredNodes}
          edges={animatedEdges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={onNodeClick}
          onEdgeClick={onEdgeClick}
          onPaneClick={onPaneClick}
          nodeTypes={nodeTypes}
          fitView
          className="bg-gradient-to-br from-slate-50 via-gray-50 to-slate-100 dark:from-slate-900 dark:via-gray-900 dark:to-slate-800"
        >
          <Controls className="!bg-white/80 dark:!bg-gray-800/80 !border-gray-200 dark:!border-gray-700 !rounded-lg !shadow-lg" />
          <MiniMap
            nodeColor={(node) => {
              const data = node.data as CustomNodeData | undefined;
              if (data?.layer === 'overlay') return '#06b6d4';
              if (data?.status === 'error') return '#ef4444';
              if (data?.status === 'warning') return '#f59e0b';
              return '#22c55e';
            }}
            className="!bg-white/80 dark:!bg-gray-800/80 !border-gray-200 dark:!border-gray-700 !rounded-lg"
            maskColor="rgba(0, 0, 0, 0.08)"
          />
          <Background variant={BackgroundVariant.Lines} color="#e2e8f0" gap={40} size={1} />

          {/* Overlay Network Info Panel */}
          {showOverlayPanel && (
            <Panel position="top-left" className="!m-4">
              <div className="bg-gradient-to-br from-cyan-500/10 to-blue-500/10 backdrop-blur rounded-xl shadow-lg border border-cyan-200 dark:border-cyan-800 p-3 min-w-[180px]">
                <div className="flex items-center gap-2 mb-2">
                  <Layers className="w-4 h-4 text-cyan-600" />
                  <span className="text-xs font-semibold text-cyan-700 dark:text-cyan-300">VxLAN 오버레이</span>
                </div>
                <div className="space-y-2">
                  {/* VxLAN 5000 */}
                  <div className="bg-white/60 dark:bg-gray-800/60 rounded-lg p-2">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-medium text-gray-600 dark:text-gray-400">VNI 5000</span>
                      <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="flex-1 h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                        <div className="h-full rounded-full animate-pulse" style={{ width: '75%', backgroundColor: VXLAN_COLORS[5000] }} />
                      </div>
                      <span className="text-[9px] text-gray-500">3 VTEPs</span>
                    </div>
                  </div>
                  {/* VxLAN 5100 */}
                  <div className="bg-white/60 dark:bg-gray-800/60 rounded-lg p-2">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-medium text-gray-600 dark:text-gray-400">VNI 5100</span>
                      <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="flex-1 h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                        <div className="h-full rounded-full animate-pulse" style={{ width: '50%', backgroundColor: VXLAN_COLORS[5100] }} />
                      </div>
                      <span className="text-[9px] text-gray-500">2 VTEPs</span>
                    </div>
                  </div>
                </div>
                <div className="mt-2 pt-2 border-t border-cyan-200/50 dark:border-cyan-800/50">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-gray-500">Overlay 노드</span>
                    <span className="font-medium text-cyan-600">{nodes.filter(n => n.data?.layer === 'overlay').length}</span>
                  </div>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-gray-500">터널 연결</span>
                    <span className="font-medium text-cyan-600">{edges.filter(e => e.data?.type === 'vxlan').length}</span>
                  </div>
                </div>
              </div>
            </Panel>
          )}

          {/* Stats Panel */}
          <Panel position="bottom-left" className="!m-4">
            <div className="bg-white/95 dark:bg-gray-800/95 backdrop-blur rounded-xl shadow-lg border border-gray-200 dark:border-gray-700 p-3">
              <div className="text-xs font-semibold text-gray-700 dark:text-gray-200 mb-2">토폴로지 현황</div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px]">
                <span className="text-gray-500">전체 노드</span><span className="font-medium text-gray-800 dark:text-gray-200">{nodes.length}</span>
                <span className="text-gray-500">전체 연결</span><span className="font-medium text-gray-800 dark:text-gray-200">{edges.length}</span>
                <span className="text-cyan-500">오버레이</span><span className="font-medium text-cyan-600">{nodes.filter(n => n.data?.layer === 'overlay').length}</span>
                <span className="text-emerald-500">언더레이</span><span className="font-medium text-emerald-600">{nodes.filter(n => n.data?.layer === 'underlay').length}</span>
              </div>
            </div>
          </Panel>

          {/* Legend */}
          <Panel position="top-right" className="!m-4">
            <div className="bg-white/95 dark:bg-gray-800/95 backdrop-blur rounded-xl shadow-lg border border-gray-200 dark:border-gray-700 p-3">
              <div className="text-xs font-semibold text-gray-700 dark:text-gray-200 mb-2">범례</div>
              <div className="space-y-1.5 text-[11px]">
                <div className="text-[9px] font-medium text-gray-400 uppercase tracking-wider mb-1">Overlay</div>
                <div className="flex items-center gap-2">
                  <div className="w-5 h-3 rounded-full border-2 border-dashed" style={{ borderColor: VXLAN_COLORS[5000] }} />
                  <span className="text-gray-600 dark:text-gray-400">VxLAN 터널</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-5 h-4 rounded" style={{ backgroundColor: VXLAN_COLORS[5000], opacity: 0.7 }} />
                  <span className="text-gray-600 dark:text-gray-400">VTEP</span>
                </div>
                <div className="text-[9px] font-medium text-gray-400 uppercase tracking-wider mt-2 mb-1">Underlay</div>
                <div className="flex items-center gap-2">
                  <div className="w-5 h-4 rounded bg-gradient-to-br from-white to-gray-100 border border-gray-300" />
                  <span className="text-gray-600 dark:text-gray-400">스위치</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-5 h-4 rounded bg-gradient-to-br from-gray-700 to-gray-900" />
                  <span className="text-gray-600 dark:text-gray-400">서버</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-6 h-0.5 rounded" style={{ backgroundColor: VLAN_COLORS[100] }} />
                  <span className="text-gray-600 dark:text-gray-400">VLAN</span>
                </div>
              </div>
            </div>
          </Panel>

          {/* Layer View Indicator */}
          {viewLayer !== 'all' && (
            <Panel position="top-center" className="!mt-4">
              <div className={cn(
                'px-4 py-1.5 rounded-full shadow-lg text-xs font-medium',
                viewLayer === 'overlay' ? 'bg-cyan-500 text-white' : 'bg-emerald-500 text-white'
              )}>
                {viewLayer === 'overlay' ? 'VxLAN 오버레이 뷰' : '물리 언더레이 뷰'}
              </div>
            </Panel>
          )}

          {/* Mode Indicator */}
          {editorMode !== 'select' && viewLayer === 'all' && (
            <Panel position="top-center" className="!mt-4">
              <div className="bg-blue-500 text-white px-4 py-1.5 rounded-full shadow-lg text-xs font-medium">
                {editorMode === 'add-node' && `노드 추가 (${nodeToAdd})`}
                {editorMode === 'add-link' && (pendingConnection ? '두 번째 노드 선택' : '첫 번째 노드 선택')}
                {editorMode === 'delete' && '삭제할 항목 클릭'}
                {editorMode === 'edit' && '편집할 항목 클릭'}
              </div>
            </Panel>
          )}
        </ReactFlow>
      </div>

      {/* Node Modal */}
      {showNodeModal && selectedNode && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 w-80 mx-4">
            <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-4">노드 편집</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">레이블</label>
                <input
                  type="text"
                  defaultValue={selectedNode.data?.label}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  onChange={(e) => setSelectedNode({ ...selectedNode, data: { ...selectedNode.data, label: e.target.value } })}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">상태</label>
                <select
                  defaultValue={selectedNode.data?.status}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  onChange={(e) => setSelectedNode({ ...selectedNode, data: { ...selectedNode.data, status: e.target.value as 'active' | 'warning' | 'error' | 'inactive' } })}
                >
                  <option value="active">활성</option>
                  <option value="warning">경고</option>
                  <option value="error">오류</option>
                  <option value="inactive">비활성</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">VLAN</label>
                <select
                  defaultValue={selectedNode.data?.vlan || ''}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  onChange={(e) => setSelectedNode({ ...selectedNode, data: { ...selectedNode.data, vlan: e.target.value ? Number(e.target.value) : undefined } })}
                >
                  <option value="">없음</option>
                  <option value="100">VLAN 100</option>
                  <option value="200">VLAN 200</option>
                  <option value="300">VLAN 300</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">VxLAN</label>
                <select
                  defaultValue={selectedNode.data?.vxlan || ''}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  onChange={(e) => setSelectedNode({ ...selectedNode, data: { ...selectedNode.data, vxlan: e.target.value ? Number(e.target.value) : undefined } })}
                >
                  <option value="">없음</option>
                  <option value="5000">VNI 5000</option>
                  <option value="5100">VNI 5100</option>
                  <option value="5200">VNI 5200</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setShowNodeModal(false)} className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">취소</button>
              <button onClick={() => updateNode(selectedNode.id, selectedNode.data)} className="px-4 py-2 text-sm bg-blue-500 text-white rounded-lg hover:bg-blue-600">저장</button>
            </div>
          </div>
        </div>
      )}

      {/* Edge Modal */}
      {showEdgeModal && selectedEdge && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-6 w-80 mx-4">
            <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-4">연결 편집</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">유형</label>
                <select
                  defaultValue={selectedEdge.data?.type || 'physical'}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                  onChange={(e) => {
                    const type = e.target.value as 'physical' | 'vlan' | 'vxlan';
                    let style = { stroke: '#86efac', strokeWidth: 2 };
                    if (type === 'vlan') style = { stroke: VLAN_COLORS[100], strokeWidth: 1.5 };
                    else if (type === 'vxlan') style = { stroke: VXLAN_COLORS[5000], strokeWidth: 2 };
                    setSelectedEdge({ ...selectedEdge, data: { type, vlanId: selectedEdge.data?.vlanId, vni: selectedEdge.data?.vni }, style });
                  }}
                >
                  <option value="physical">물리적</option>
                  <option value="vlan">VLAN</option>
                  <option value="vxlan">VxLAN</option>
                </select>
              </div>
              {selectedEdge.data?.type === 'vlan' && (
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">VLAN ID</label>
                  <select
                    defaultValue={selectedEdge.data?.vlanId || 100}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    onChange={(e) => {
                      const vlanId = Number(e.target.value);
                      setSelectedEdge({ ...selectedEdge, data: { type: selectedEdge.data?.type || 'vlan', vlanId }, style: { stroke: VLAN_COLORS[vlanId], strokeWidth: 1.5 } });
                    }}
                  >
                    <option value="100">100</option>
                    <option value="200">200</option>
                    <option value="300">300</option>
                  </select>
                </div>
              )}
              {selectedEdge.data?.type === 'vxlan' && (
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">VNI</label>
                  <select
                    defaultValue={selectedEdge.data?.vni || 5000}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
                    onChange={(e) => {
                      const vni = Number(e.target.value);
                      setSelectedEdge({ ...selectedEdge, data: { type: selectedEdge.data?.type || 'vxlan', vni }, style: { stroke: VXLAN_COLORS[vni], strokeWidth: 2 }, animated: true });
                    }}
                  >
                    <option value="5000">5000</option>
                    <option value="5100">5100</option>
                    <option value="5200">5200</option>
                  </select>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setShowEdgeModal(false)} className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">취소</button>
              <button onClick={() => updateEdge(selectedEdge.id, selectedEdge)} className="px-4 py-2 text-sm bg-blue-500 text-white rounded-lg hover:bg-blue-600">저장</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function IsometricTopologyEditor() {
  return (
    <ReactFlowProvider>
      <IsometricTopologyEditorInner />
    </ReactFlowProvider>
  );
}
