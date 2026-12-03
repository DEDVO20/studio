'use client';

import { Line, LineChart, ResponsiveContainer, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  ChartContainer,
  ChartTooltipContent,
} from '@/components/ui/chart';
import { formatBillingDay, formatBillingRange, type BillingRange } from '@/lib/billing-period';
import { Skeleton } from '../ui/skeleton';

const chartConfig = {
  sales: {
    label: 'Ventas',
    color: 'hsl(var(--primary))',
  },
};

type SalesChartProps = {
    period?: BillingRange;
    salesByDay: Array<{ date: string; sales: number | null }>;
    isLoading: boolean;
};

export function SalesChart({ period, salesByDay, isLoading }: SalesChartProps) {
  const renderContent = () => {
    if (isLoading) {
        return <Skeleton className="h-[250px] w-full" />;
    }
    if (!period) {
      return <p className="py-10 text-center text-sm text-muted-foreground">No se pudo cargar el período comercial.</p>;
    }

    return (
        <ChartContainer config={chartConfig} className="h-[250px] w-full">
            <ResponsiveContainer>
            <LineChart
                data={salesByDay}
                margin={{ top: 5, right: 10, left: -20, bottom: 0 }}
            >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8}
                    tickFormatter={(day) => formatBillingDay(day, true)} />
                <YAxis 
                    tickLine={false} 
                    axisLine={false} 
                    tickMargin={8} 
                    tickFormatter={(value) => {
                        if (value >= 1000000) return `$${Number(value) / 1000000}M`;
                        if (value >= 1000) return `$${Number(value) / 1000}k`;
                        return `$${value}`;
                    }}
                />
                <Tooltip
                    cursor={false}
                    content={<ChartTooltipContent 
                        indicator="dot" 
                    labelFormatter={(_, items) => {
                        const day = items[0]?.payload?.date;
                        return day ? formatBillingDay(day) : '';
                    }}
                        formatter={(value) => `$${Number(value).toLocaleString('es-CO')}`}
                    />}
                />
                <Line
                    dataKey="sales"
                    type="monotone"
                    stroke="hsl(var(--primary))"
                    strokeWidth={2}
                    dot={true}
                />
            </LineChart>
            </ResponsiveContainer>
        </ChartContainer>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Ventas del período actual</CardTitle>
        {period && <CardDescription>{formatBillingRange(period)} · Hora de Colombia</CardDescription>}
      </CardHeader>
      <CardContent>
        {renderContent()}
      </CardContent>
    </Card>
  );
}
