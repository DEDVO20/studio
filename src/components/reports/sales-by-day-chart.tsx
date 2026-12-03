
'use client';

import { useMemo } from 'react';
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { billingDay, formatBillingDay } from '@/lib/billing-period';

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
import type { Invoice } from '@/lib/types';
import { Skeleton } from '../ui/skeleton';

const chartConfig = {
  sales: {
    label: 'Ventas',
    color: 'hsl(var(--primary))',
  },
};

type SalesByDayChartProps = {
  invoices: Invoice[];
  isLoading: boolean;
};

export function SalesByDayChart({ invoices, isLoading }: SalesByDayChartProps) {
  
  const chartData = useMemo(() => {
    if (!invoices || invoices.length === 0) return [];
    
    const salesByDay: Record<string, number> = {};

    invoices.forEach(invoice => {
        const day = billingDay(invoice.createdAt);
        if (!salesByDay[day]) {
            salesByDay[day] = 0;
        }
        salesByDay[day] += invoice.total;
    });

    return Object.keys(salesByDay).sort().map((date) => ({ date, sales: salesByDay[date] }));

  }, [invoices]);

  const renderContent = () => {
    if (isLoading) {
      return <Skeleton className="h-[250px] w-full" />;
    }

    if (chartData.length === 0) {
      return (
        <div className="flex h-[250px] w-full items-center justify-center text-muted-foreground">
          No hay datos de ventas para este período.
        </div>
      );
    }
    
    return (
      <ChartContainer config={chartConfig} className="h-[250px] w-full">
        <ResponsiveContainer>
          <BarChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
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
              <Bar dataKey="sales" fill="hsl(var(--primary))" radius={4} />
          </BarChart>
        </ResponsiveContainer>
      </ChartContainer>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Ventas por Día</CardTitle>
        <CardDescription>
          Rendimiento de ventas durante el período seleccionado.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {renderContent()}
      </CardContent>
    </Card>
  );
}
