import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { BaseTenantScopedRepository } from '../../database/tenant-scoped.repository';
import { Lead, type LeadDocument } from './schemas/lead.schema';
import { ProductAsset, type ProductAssetDocument } from './schemas/product-asset.schema';
import { Product, type ProductDocument } from './schemas/product.schema';
import { Project, type ProjectDocument } from './schemas/project.schema';
import { Room, type RoomDocument } from './schemas/room.schema';

@Injectable()
export class ProductsRepository extends BaseTenantScopedRepository<Product> {
  constructor(@InjectModel(Product.name) model: Model<ProductDocument>) {
    super(model);
  }
}

@Injectable()
export class ProductAssetsRepository extends BaseTenantScopedRepository<ProductAsset> {
  constructor(@InjectModel(ProductAsset.name) model: Model<ProductAssetDocument>) {
    super(model);
  }
}

@Injectable()
export class RoomsRepository extends BaseTenantScopedRepository<Room> {
  constructor(@InjectModel(Room.name) model: Model<RoomDocument>) {
    super(model);
  }
}

@Injectable()
export class ProjectsRepository extends BaseTenantScopedRepository<Project> {
  constructor(@InjectModel(Project.name) model: Model<ProjectDocument>) {
    super(model);
  }
}

@Injectable()
export class LeadsRepository extends BaseTenantScopedRepository<Lead> {
  constructor(@InjectModel(Lead.name) model: Model<LeadDocument>) {
    super(model);
  }
}
