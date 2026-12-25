import React from 'react';
import { COLORS } from '../constants';
import { ResourceType } from '../types';

export const CATEGORY_MARKER_SIZE = 30;
export const CATEGORY_MARKER_SELECTED_SIZE = 38;
export const CATEGORY_ICON_INK = '#134e4a';
export const CATEGORY_SELECTED_RING_COLOR = '#115e59';

/**
 * Single source of truth for resource category SVG icon paths (24x24 viewBox).
 * Reused across category tabs, directory/popup badges, map legend, and markers.
 */
export const CATEGORY_ICON_PATHS: Record<ResourceType, string> = {
  [ResourceType.SPECIALIST]: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM5 21a7 7 0 0114 0',
  [ResourceType.REHAB]:
    'M20.8 5.6a5.4 5.4 0 00-7.6 0L12 6.8l-1.2-1.2a5.4 5.4 0 10-7.6 7.6L12 21.8l8.8-8.6a5.4 5.4 0 000-7.6z',
  [ResourceType.SUPPORT]:
    'M17 20h5v-2a3 3 0 00-5.4-1.8M17 20H7m10 0v-2c0-.7-.1-1.3-.4-1.8M7 20H2v-2a3 3 0 015.4-1.8M7 20v-2c0-.7.1-1.3.4-1.8m0 0a5 5 0 019.2 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z',
  [ResourceType.NUTRITION]:
    'M12 3a6 6 0 00-6 6c0 4 6 12 6 12s6-8 6-12a6 6 0 00-6-6zm0 8a2 2 0 110-4 2 2 0 010 4z',
};

export const ALL_RESOURCES_ICON_PATH = 'M4 6h16M4 12h16M4 18h16';

export interface CategoryLegendItem {
  type: ResourceType;
  label: string;
  color: string;
}

export const CATEGORY_LEGEND_ITEMS: CategoryLegendItem[] = [
  {
    type: ResourceType.SPECIALIST,
    label: 'MS Specialists',
    color: COLORS[ResourceType.SPECIALIST],
  },
  {
    type: ResourceType.REHAB,
    label: 'Rehab Centers',
    color: COLORS[ResourceType.REHAB],
  },
  {
    type: ResourceType.SUPPORT,
    label: 'Support Groups',
    color: COLORS[ResourceType.SUPPORT],
  },
];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function getCategoryAccentColor(type: ResourceType): string {
  const color = COLORS[type];
  return color && HEX_COLOR_RE.test(color) ? color : COLORS.ALL;
}

export interface ResourceCategoryIconProps {
  type: ResourceType;
  className?: string;
  strokeWidth?: number;
}

export const ResourceCategoryIcon: React.FC<ResourceCategoryIconProps> = ({
  type,
  className = 'h-4 w-4',
  strokeWidth = 2.2,
}) => {
  const d = CATEGORY_ICON_PATHS[type] ?? CATEGORY_ICON_PATHS[ResourceType.SPECIALIST];
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
  );
};

/**
 * Generates static, XSS-safe HTML for Leaflet L.divIcon markers.
 * Only static SVG path constants and validated 6-digit hex colors are embedded.
 */
export function buildCategoryMarkerHtml(type: ResourceType, selected: boolean): string {
  const accentColor = getCategoryAccentColor(type);
  const path = CATEGORY_ICON_PATHS[type] ?? CATEGORY_ICON_PATHS[ResourceType.SPECIALIST];
  const size = selected ? CATEGORY_MARKER_SELECTED_SIZE : CATEGORY_MARKER_SIZE;
  const iconSize = selected ? 18 : 15;
  const stateClass = selected ? ' ms-category-marker--selected' : '';
  const dataSelected = selected ? 'true' : 'false';

  return (
    `<span class="ms-category-marker${stateClass}" data-selected="${dataSelected}" ` +
    `style="width:${size}px;height:${size}px;border-color:${accentColor};` +
    `${selected ? `box-shadow:0 0 0 3px ${CATEGORY_SELECTED_RING_COLOR},0 0 0 6px rgba(17,94,89,0.24),0 4px 12px rgba(19,78,74,0.32);` : ''}" ` +
    `aria-hidden="true">` +
    `<svg viewBox="0 0 24 24" width="${iconSize}" height="${iconSize}" fill="none" stroke="${CATEGORY_ICON_INK}" stroke-width="2.2" aria-hidden="true">` +
    `<path stroke-linecap="round" stroke-linejoin="round" d="${path}" />` +
    `</svg>` +
    `</span>`
  );
}
