import { Badge } from "@/components/ui/badge"

import { memoryTypeMeta, type MemoryType } from "./memory-type"

function MemoryTypeBadge({
  type,
  className,
}: {
  type: MemoryType
  className?: string
}) {
  return (
    <Badge variant={type} className={className}>
      {memoryTypeMeta[type].label}
    </Badge>
  )
}

export { MemoryTypeBadge }
