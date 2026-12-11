import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';

import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import {
  Cart,
  CartDocument,
  CartItem,
} from '../../carts/schemas/cart.schema';

@Injectable()
export class CartMultiAgentService {
  constructor(
    @InjectModel(Cart.name)
    private readonly cartModel: Model<CartDocument>,
  ) {}

  // ==========================================
  // HELPER: CALCULATE TOTAL PRICE
  // ==========================================
  private calculateTotalPrice(items: CartItem[]): number {
    return items.reduce(
      (total, item) => total + item.price * item.quantity,
      0,
    );
  }

  // ==========================================
  // HELPER: GET OR CREATE CART
  // ==========================================
  private async getOrCreateCart(userId: string) {
    return this.cartModel
      .findOneAndUpdate(
        { userId },
        {
          $setOnInsert: {
            userId,
            items: [],
            totalPrice: 0,
          },
        },
        {
          new: true,
          upsert: true,
        },
      )
      .orFail()
      .exec();
  }

  // ==========================================
  // HELPER: VALIDATE SKU
  // ==========================================
  private validateSku(sku: string): void {
    if (typeof sku !== 'string' || !sku.trim()) {
      throw new BadRequestException('SKU không hợp lệ');
    }
  }

  // ==========================================
  // HELPER: VALIDATE QUANTITY
  // ==========================================
  private validateQuantity(quantity: number): void {
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      throw new BadRequestException(
        'Số lượng phải là số nguyên lớn hơn 0',
      );
    }
  }

  // ==========================================
  // HELPER: VALIDATE ITEM
  // ==========================================
  private validateItem(item: CartItem): void {
    if (!item || typeof item !== 'object') {
      throw new BadRequestException(
        'Thông tin sản phẩm không hợp lệ',
      );
    }

    const fields = [
      item.productId,
      item.sku,
      item.variantSlug,
      item.productName,
      item.imageUrl,
    ];

    if (
      fields.some(
        (field) =>
          typeof field !== 'string' || !field.trim(),
      )
    ) {
      throw new BadRequestException(
        'Thông tin sản phẩm không đầy đủ',
      );
    }

    if (!Number.isFinite(item.price) || item.price < 0) {
      throw new BadRequestException(
        'Giá sản phẩm không hợp lệ',
      );
    }

    this.validateQuantity(item.quantity);
  }

  // ==========================================
  // 1. (GET) CART
  // ==========================================
  async getCart(userId: string): Promise<Cart> {
    return this.getOrCreateCart(userId);
  }

  // ==========================================
  // 2. (POST) ADD ITEM
  // ==========================================
  async addItem(
    userId: string,
    item: CartItem,
  ): Promise<Cart> {
    this.validateItem(item);

    const cart = await this.getOrCreateCart(userId);

    const existingItem = cart.items.find(
      (i) => i.sku === item.sku,
    );

    // Sản phẩm đã tồn tại trong giỏ hàng
    if (existingItem) {
      const newQuantity =
        existingItem.quantity + item.quantity;

      this.validateQuantity(newQuantity);

      existingItem.quantity = newQuantity;
      existingItem.price = item.price;
    }

    // Sản phẩm chưa tồn tại trong giỏ hàng
    else {
      cart.items.push({
        productId: item.productId,
        sku: item.sku,
        variantSlug: item.variantSlug,
        productName: item.productName,
        imageUrl: item.imageUrl,
        quantity: item.quantity,
        price: item.price,
      });
    }

    cart.totalPrice = this.calculateTotalPrice(cart.items);

    return cart.save();
  }

  // ==========================================
  // 3. (PUT) UPDATE ITEM QUANTITY
  // ==========================================
  async updateQuantity(
    userId: string,
    sku: string,
    quantity: number,
  ): Promise<Cart> {
    this.validateSku(sku);
    this.validateQuantity(quantity);

    const cart = await this.cartModel
      .findOne({ userId })
      .exec();

    if (!cart) {
      throw new NotFoundException(
        'Không tìm thấy giỏ hàng',
      );
    }

    const item = cart.items.find(
      (i) => i.sku === sku,
    );

    if (!item) {
      throw new NotFoundException(
        'Không tìm thấy sản phẩm trong giỏ hàng',
      );
    }

    // Cập nhật trực tiếp số lượng
    item.quantity = quantity;

    cart.totalPrice = this.calculateTotalPrice(cart.items);

    return cart.save();
  }

  // ==========================================
  // 4. (DELETE) REMOVE ITEM
  // ==========================================
  async removeItem(
    userId: string,
    sku: string,
  ): Promise<Cart> {
    this.validateSku(sku);

    const cart = await this.cartModel
      .findOne({ userId })
      .exec();

    if (!cart) {
      throw new NotFoundException(
        'Không tìm thấy giỏ hàng',
      );
    }

    const exists = cart.items.some(
      (item) => item.sku === sku,
    );

    if (!exists) {
      throw new NotFoundException(
        'Không tìm thấy sản phẩm trong giỏ hàng',
      );
    }

    cart.items = cart.items.filter(
      (item) => item.sku !== sku,
    );

    cart.totalPrice = this.calculateTotalPrice(cart.items);

    return cart.save();
  }

  // ==========================================
  // 5. (DELETE) CLEAR CART
  // ==========================================
  async clearCart(userId: string): Promise<Cart> {
    const cart = await this.cartModel
      .findOne({ userId })
      .exec();

    if (!cart) {
      throw new NotFoundException(
        'Không tìm thấy giỏ hàng',
      );
    }

    cart.items = [];
    cart.totalPrice = 0;

    return cart.save();
  }
}