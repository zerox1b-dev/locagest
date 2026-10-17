import * as React from "react"
import * as RechartsPrimitive from "recharts"
import { cn } from "@/lib/utils"

/** Gráficos do shadcn/ui (Recharts): as cores vêm de variáveis CSS do tema, então seguem a cor de destaque e o modo escuro. */

export type ChartConfig = Record<
  string,
  {
    label?: React.ReactNode
    icon?: React.ComponentType
    color?: string
  }
>

type ChartContextProps = { config: ChartConfig }

const ChartContext = React.createContext<ChartContextProps | null>(null)

function useChart() {
  const context = React.useContext(ChartContext)
  if (!context) throw new Error("useChart deve ser usado dentro de <ChartContainer />")
  return context
}

function ChartContainer({
  id,
  className,
  children,
  config,
  ...props
}: React.ComponentProps<"div"> & {
  config: ChartConfig
  children: React.ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>["children"]
}) {
  const uniqueId = React.useId()
  const chartId = `chart-${id ?? uniqueId.replace(/:/g, "")}`

  return (
    <ChartContext.Provider value={{ config }}>
      <div
        data-slot="chart"
        data-chart={chartId}
        className={cn(
          "flex aspect-video justify-center text-xs [&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line[stroke='#ccc']]:stroke-border/50 [&_.recharts-curve.recharts-tooltip-cursor]:stroke-border [&_.recharts-dot[stroke='#fff']]:stroke-transparent [&_.recharts-layer]:outline-hidden [&_.recharts-sector]:outline-hidden [&_.recharts-surface]:outline-hidden",
          className
        )}
        {...props}
      >
        <ChartStyle id={chartId} config={config} />
        <RechartsPrimitive.ResponsiveContainer initialDimension={{ width: 320, height: 200 }}>
          {children}
        </RechartsPrimitive.ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  )
}

/** Define `--color-<série>` para cada série do gráfico, a partir da configuração. */
function ChartStyle({ id, config }: { id: string; config: ChartConfig }) {
  const colorConfig = Object.entries(config).filter(([, c]) => c.color)
  if (!colorConfig.length) return null
  const css = `[data-chart=${id}] {\n${colorConfig.map(([chave, c]) => `  --color-${chave}: ${c.color};`).join("\n")}\n}`
  return <style dangerouslySetInnerHTML={{ __html: css }} />
}

const ChartTooltip = RechartsPrimitive.Tooltip

interface ItemDeDica {
  dataKey?: string | number
  name?: string | number
  value?: number | string
  color?: string
  payload?: Record<string, unknown>
}

function ChartTooltipContent({
  active,
  payload,
  label,
  className,
  formatadorDoRotulo,
  formatadorDoValor,
}: {
  active?: boolean
  payload?: readonly ItemDeDica[]
  label?: React.ReactNode
  className?: string
  formatadorDoRotulo?: (rotulo: unknown, itens: readonly ItemDeDica[]) => React.ReactNode
  formatadorDoValor?: (valor: number | string, nome: string) => React.ReactNode
}) {
  const { config } = useChart()
  if (!active || !payload?.length) return null

  const rotulo = formatadorDoRotulo ? formatadorDoRotulo(label, payload) : label
  return (
    <div className={cn("grid min-w-32 items-start gap-1.5 rounded-lg border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-xl", className)}>
      {rotulo ? <div className="font-medium">{rotulo}</div> : null}
      <div className="grid gap-1.5">
        {payload.map((item) => {
          const chave = String(item.dataKey ?? item.name ?? "valor")
          const serie = config[chave]
          const valor = item.value
          return (
            <div key={chave} className="flex items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: item.color ?? `var(--color-${chave})` }} aria-hidden />
              <span className="text-muted-foreground">{serie?.label ?? item.name}</span>
              {valor !== undefined && (
                <span className="ml-auto font-mono font-medium text-foreground tabular-nums">
                  {formatadorDoValor ? formatadorDoValor(valor, chave) : typeof valor === "number" ? valor.toLocaleString("pt-BR") : valor}
                </span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export { ChartContainer, ChartTooltip, ChartTooltipContent, ChartStyle }
