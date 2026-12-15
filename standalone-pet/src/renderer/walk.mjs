export function clampPosition(position, size, workArea, margin = 12) {
  const maxX = workArea.x + workArea.width - size.width - margin;
  const maxY = workArea.y + workArea.height - size.height - margin;
  return {
    x: Math.round(Math.min(maxX, Math.max(workArea.x + margin, position.x))),
    y: Math.round(Math.min(maxY, Math.max(workArea.y + margin, position.y)))
  };
}

export function createWalkPlan(bounds, workArea, margin = 12) {
  const visibleOrigin = clampPosition(bounds, bounds, workArea, 0);
  const isAlreadyVisible = visibleOrigin.x === Math.round(bounds.x) && visibleOrigin.y === Math.round(bounds.y);
  const origin = isAlreadyVisible ? visibleOrigin : clampPosition(bounds, bounds, workArea, margin);
  return {
    origin,
    left: { x: Math.round(workArea.x + margin), y: origin.y }
  };
}

export function interpolatePosition(from, to, progress) {
  const amount = Math.min(1, Math.max(0, progress));
  return {
    x: Math.round(from.x + (to.x - from.x) * amount),
    y: Math.round(from.y + (to.y - from.y) * amount)
  };
}
