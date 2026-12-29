import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditLogsModule } from '../audit-logs/audit-logs.module';
import { AuthModule } from '../auth/auth.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { Tenant, TenantSchema } from '../tenants/schemas/tenant.schema';
import {
  AssetsController,
  CategoriesController,
  LeadsController,
  ProductsController,
  ProjectsController,
  PublicVisualizerController,
  RoomsController,
} from './catalogue.controllers';
import {
  LeadsRepository,
  ProductAssetsRepository,
  ProductsRepository,
  ProjectsRepository,
  RoomsRepository,
} from './catalogue.repositories';
import { CatalogueService } from './catalogue.service';
import { CustomerFlowService } from './customer-flow.service';
import { Category, CategorySchema } from './schemas/category.schema';
import { Lead, LeadSchema } from './schemas/lead.schema';
import { ProductAsset, ProductAssetSchema } from './schemas/product-asset.schema';
import { Product, ProductSchema } from './schemas/product.schema';
import { Project, ProjectSchema } from './schemas/project.schema';
import { Room, RoomSchema } from './schemas/room.schema';

@Module({
  imports: [
    AuthModule,
    TenancyModule,
    AuditLogsModule,
    MongooseModule.forFeature([
      { name: Tenant.name, schema: TenantSchema },
      { name: Category.name, schema: CategorySchema },
      { name: Product.name, schema: ProductSchema },
      { name: ProductAsset.name, schema: ProductAssetSchema },
      { name: Room.name, schema: RoomSchema },
      { name: Project.name, schema: ProjectSchema },
      { name: Lead.name, schema: LeadSchema },
    ]),
  ],
  controllers: [
    CategoriesController,
    ProductsController,
    AssetsController,
    RoomsController,
    ProjectsController,
    LeadsController,
    PublicVisualizerController,
  ],
  providers: [
    ProductsRepository,
    ProductAssetsRepository,
    RoomsRepository,
    ProjectsRepository,
    LeadsRepository,
    CatalogueService,
    CustomerFlowService,
  ],
  exports: [CatalogueService, CustomerFlowService],
})
export class CatalogueModule {}
