'use client';

import { MoreHorizontal, PlusCircle, File } from 'lucide-react';
import Image from 'next/image';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import type { Product } from '@/lib/types';
import { Skeleton } from '../ui/skeleton';
import { useUserProfile } from '@/hooks/use-user-profile';
import { useMemo } from 'react';

type ProductsTableProps = {
  products: Product[];
  onAddProduct: () => void;
  onEditProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onExport: () => void;
  isLoading: boolean;
};

export function ProductsTable({ products, onAddProduct, onEditProduct, onDeleteProduct, onExport, isLoading }: ProductsTableProps) {
  const { profile } = useUserProfile();

  const { allProducts, activeProducts, archivedProducts } = useMemo(() => {
    const allProds = products || [];
    return {
      allProducts: allProds,
      activeProducts: allProds.filter(p => p.isActive),
      archivedProducts: allProds.filter(p => !p.isActive),
    }
  }, [products]);
  
  const renderTableBody = (productsToRender: Product[], emptyMessage: string) => {
    if (isLoading) {
      return Array.from({ length: 5 }).map((_, i) => (
        <TableRow key={i}>
          <TableCell className="hidden sm:table-cell">
            <Skeleton className="aspect-square rounded-md h-16 w-16" />
          </TableCell>
          <TableCell>
            <Skeleton className="h-4 w-3/4" />
          </TableCell>
          <TableCell>
            <Skeleton className="h-6 w-20" />
          </TableCell>
          <TableCell>
             <Skeleton className="h-4 w-16" />
          </TableCell>
          <TableCell className="hidden md:table-cell">
            <Skeleton className="h-4 w-12" />
          </TableCell>
          <TableCell className="hidden md:table-cell">
            <Skeleton className="h-4 w-24" />
          </TableCell>
          <TableCell>
            <Skeleton className="h-8 w-8" />
          </TableCell>
        </TableRow>
      ));
    }

    if (!productsToRender || productsToRender.length === 0) {
        return (
            <TableRow>
                <TableCell colSpan={7} className="h-24 text-center">
                    {emptyMessage}
                </TableCell>
            </TableRow>
        );
    }

    return productsToRender.map((product) => {
      if (!product || !product.id) {
        return null;
      }
      
      return (
      <TableRow key={product.id}>
        <TableCell className="hidden sm:table-cell">
          <Image
            alt={product.name}
            className="aspect-square rounded-md object-cover"
            height="64"
            src={product.imageUrl || `https://picsum.photos/seed/${product.id}/400/400`}
            width="64"
            data-ai-hint="product photo"
            unoptimized
          />
        </TableCell>
        <TableCell className="font-medium">
          {product.name}
          {product.returnableCratesPerUnit > 0 && (
            <div className="text-xs font-normal text-muted-foreground">
              Canastas retornables por unidad: {product.returnableCratesPerUnit}
            </div>
          )}
        </TableCell>
        <TableCell>
          <Badge variant={product.isActive ? 'outline' : 'secondary'}>
            {product.isActive ? 'Activo' : 'Archivado'}
          </Badge>
        </TableCell>
        <TableCell>${product.price.toLocaleString('es-CO')}</TableCell>
        <TableCell className="hidden md:table-cell">
          {product.stock}
        </TableCell>
        <TableCell className="hidden md:table-cell">
          {product.createdAt instanceof Date ? product.createdAt.toLocaleDateString() : 'Processing...'}
        </TableCell>
        <TableCell>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                aria-haspopup="true"
                size="icon"
                variant="ghost"
              >
                <MoreHorizontal className="h-4 w-4" />
                <span className="sr-only">Toggle menu</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Acciones</DropdownMenuLabel>
              <DropdownMenuItem onClick={() => onEditProduct(product)} disabled={profile?.role === 'seller'}>
                Editar
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onDeleteProduct(product.id)} className="text-destructive" disabled={profile?.role === 'seller'}>
                Eliminar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </TableCell>
      </TableRow>
    )});
  }
  
  const TableHeaderContent = () => (
    <TableHeader>
      <TableRow>
        <TableHead className="hidden w-[100px] sm:table-cell">
          <span className="sr-only">Imagen</span>
        </TableHead>
        <TableHead>Nombre</TableHead>
        <TableHead>Estado</TableHead>
        <TableHead>Precio</TableHead>
        <TableHead className="hidden md:table-cell">
          Stock
        </TableHead>
        <TableHead className="hidden md:table-cell">
          Creado en
        </TableHead>
        <TableHead>
          <span className="sr-only">Acciones</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  );

  return (
    <Tabs defaultValue="all">
      <div className="flex items-center">
        <TabsList>
          <TabsTrigger value="all">Todos</TabsTrigger>
          <TabsTrigger value="active">Activos</TabsTrigger>
          <TabsTrigger value="archived" className="hidden sm:flex">
            Archivados
          </TabsTrigger>
        </TabsList>
        <div className="ml-auto flex items-center gap-2">
          <Button size="sm" variant="outline" className="h-8 gap-1" onClick={onExport}>
            <File className="h-3.5 w-3.5" />
            <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">
              Exportar
            </span>
          </Button>
          <Button size="sm" className="h-8 gap-1" onClick={onAddProduct} disabled={profile?.role === 'seller'}>
            <PlusCircle className="h-3.5 w-3.5" />
            <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">
              Añadir Producto
            </span>
          </Button>
        </div>
      </div>
      <TabsContent value="all">
        <Card>
          <CardHeader>
            <CardTitle>Productos</CardTitle>
            <CardDescription>
              Gestiona todos tus productos y mira el estado de su inventario.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeaderContent />
              <TableBody>
                {renderTableBody(allProducts, 'No se encontraron productos.')}
              </TableBody>
            </Table>
          </CardContent>
          <CardFooter>
            <div className="text-xs text-muted-foreground">
              Mostrando <strong>{isLoading ? '...' : allProducts.length}</strong> de <strong>{isLoading ? '...' : allProducts.length}</strong> productos
            </div>
          </CardFooter>
        </Card>
      </TabsContent>
      <TabsContent value="active">
        <Card>
          <CardHeader>
            <CardTitle>Productos Activos</CardTitle>
            <CardDescription>
              Productos disponibles para la venta en el POS.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeaderContent />
              <TableBody>
                {renderTableBody(activeProducts, 'No hay productos activos.')}
              </TableBody>
            </Table>
          </CardContent>
          <CardFooter>
            <div className="text-xs text-muted-foreground">
              Mostrando <strong>{isLoading ? '...' : activeProducts.length}</strong> productos activos.
            </div>
          </CardFooter>
        </Card>
      </TabsContent>
       <TabsContent value="archived">
        <Card>
          <CardHeader>
            <CardTitle>Productos Archivados</CardTitle>
            <CardDescription>
              Productos que no están disponibles para la venta.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeaderContent />
              <TableBody>
                {renderTableBody(archivedProducts, 'No hay productos archivados.')}
              </TableBody>
            </Table>
          </CardContent>
          <CardFooter>
            <div className="text-xs text-muted-foreground">
              Mostrando <strong>{isLoading ? '...' : archivedProducts.length}</strong> productos archivados.
            </div>
          </CardFooter>
        </Card>
      </TabsContent>
    </Tabs>
  );
}
