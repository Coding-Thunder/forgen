import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AiGatewayModule } from '../ai-gateway/ai-gateway.module';
import { CatalogueModule } from '../catalogue/catalogue.module';
import {
  ProductAssetsRepository,
  ProductsRepository,
  RoomsRepository,
} from '../catalogue/catalogue.repositories';
import { Category, CategorySchema } from '../catalogue/schemas/category.schema';
import {
  ProductAsset,
  ProductAssetSchema,
} from '../catalogue/schemas/product-asset.schema';
import { Product, ProductSchema } from '../catalogue/schemas/product.schema';
import { Room, RoomSchema } from '../catalogue/schemas/room.schema';
import { CreditsModule } from '../credits/credits.module';
import { Tenant, TenantSchema } from '../tenants/schemas/tenant.schema';
import { ImageProcessorClient } from './image-processor.client';
import { AiJob, AiJobSchema } from './schemas/ai-job.schema';
import {
  Visualization,
  VisualizationSchema,
} from './schemas/visualization.schema';
import { VisualizationEngineService } from './visualization-engine.service';
import {
  PublicShareController,
  PublicVisualizationsController,
} from './visualizations.controllers';

@Module({
  imports: [
    AiGatewayModule,
    CreditsModule,
    CatalogueModule,
    MongooseModule.forFeature([
      { name: Tenant.name, schema: TenantSchema },
      { name: Category.name, schema: CategorySchema },
      { name: Product.name, schema: ProductSchema },
      { name: ProductAsset.name, schema: ProductAssetSchema },
      { name: Room.name, schema: RoomSchema },
      { name: AiJob.name, schema: AiJobSchema },
      { name: Visualization.name, schema: VisualizationSchema },
    ]),
  ],
  controllers: [PublicVisualizationsController, PublicShareController],
  providers: [
    ProductsRepository,
    ProductAssetsRepository,
    RoomsRepository,
    ImageProcessorClient,
    VisualizationEngineService,
  ],
  exports: [VisualizationEngineService],
})
export class VisualizationsModule {}
