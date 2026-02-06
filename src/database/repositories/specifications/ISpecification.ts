/**
 * Specification Pattern
 * Encapsulates query logic that can be reused and composed
 */

/**
 * SQL query result from specification
 */
export interface SqlQuery {
  query: string;
  params: unknown[];
}

/**
 * Specification interface
 */
export interface ISpecification<T> {
  /**
   * Convert specification to SQL query
   */
  toSql(): SqlQuery;

  /**
   * Check if entity satisfies the specification (in-memory)
   */
  isSatisfiedBy(entity: T): boolean;

  /**
   * Combine with another specification using AND logic
   */
  and(other: ISpecification<T>): ISpecification<T>;

  /**
   * Combine with another specification using OR logic
   */
  or(other: ISpecification<T>): ISpecification<T>;

  /**
   * Negate the specification
   */
  not(): ISpecification<T>;
}

/**
 * Abstract base specification class
 */
export abstract class BaseSpecification<T> implements ISpecification<T> {
  abstract toSql(): SqlQuery;
  abstract isSatisfiedBy(entity: T): boolean;

  and(other: ISpecification<T>): ISpecification<T> {
    return new AndSpecification(this, other);
  }

  or(other: ISpecification<T>): ISpecification<T> {
    return new OrSpecification(this, other);
  }

  not(): ISpecification<T> {
    return new NotSpecification(this);
  }
}

/**
 * AND specification combinator
 */
export class AndSpecification<T> extends BaseSpecification<T> {
  constructor(
    private left: ISpecification<T>,
    private right: ISpecification<T>
  ) {
    super();
  }

  toSql(): SqlQuery {
    const leftSql = this.left.toSql();
    const rightSql = this.right.toSql();

    return {
      query: `(${leftSql.query}) AND (${rightSql.query})`,
      params: [...leftSql.params, ...rightSql.params],
    };
  }

  isSatisfiedBy(entity: T): boolean {
    return this.left.isSatisfiedBy(entity) && this.right.isSatisfiedBy(entity);
  }
}

/**
 * OR specification combinator
 */
export class OrSpecification<T> extends BaseSpecification<T> {
  constructor(
    private left: ISpecification<T>,
    private right: ISpecification<T>
  ) {
    super();
  }

  toSql(): SqlQuery {
    const leftSql = this.left.toSql();
    const rightSql = this.right.toSql();

    return {
      query: `(${leftSql.query}) OR (${rightSql.query})`,
      params: [...leftSql.params, ...rightSql.params],
    };
  }

  isSatisfiedBy(entity: T): boolean {
    return this.left.isSatisfiedBy(entity) || this.right.isSatisfiedBy(entity);
  }
}

/**
 * NOT specification combinator
 */
export class NotSpecification<T> extends BaseSpecification<T> {
  constructor(private spec: ISpecification<T>) {
    super();
  }

  toSql(): SqlQuery {
    const sql = this.spec.toSql();

    return {
      query: `NOT (${sql.query})`,
      params: sql.params,
    };
  }

  isSatisfiedBy(entity: T): boolean {
    return !this.spec.isSatisfiedBy(entity);
  }
}

/**
 * Generic field equals specification
 */
export class FieldEqualsSpecification<T> extends BaseSpecification<T> {
  constructor(
    private field: string,
    private value: unknown,
    private dbField?: string
  ) {
    super();
  }

  toSql(): SqlQuery {
    const dbFieldName = this.dbField || this.camelToSnakeCase(this.field);
    return {
      query: `${dbFieldName} = ?`,
      params: [this.value],
    };
  }

  isSatisfiedBy(entity: T): boolean {
    return (entity as Record<string, unknown>)[this.field] === this.value;
  }

  private camelToSnakeCase(str: string): string {
    return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
  }
}

/**
 * Generic field IN specification
 */
export class FieldInSpecification<T> extends BaseSpecification<T> {
  constructor(
    private field: string,
    private values: unknown[],
    private dbField?: string
  ) {
    super();
  }

  toSql(): SqlQuery {
    const dbFieldName = this.dbField || this.camelToSnakeCase(this.field);
    const placeholders = this.values.map(() => '?').join(', ');
    return {
      query: `${dbFieldName} IN (${placeholders})`,
      params: this.values,
    };
  }

  isSatisfiedBy(entity: T): boolean {
    return this.values.includes((entity as Record<string, unknown>)[this.field]);
  }

  private camelToSnakeCase(str: string): string {
    return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
  }
}

/**
 * Generic comparison specification
 */
export class ComparisonSpecification<T> extends BaseSpecification<T> {
  constructor(
    private field: string,
    private operator: '>' | '<' | '>=' | '<=' | '!=' | 'LIKE',
    private value: unknown,
    private dbField?: string
  ) {
    super();
  }

  toSql(): SqlQuery {
    const dbFieldName = this.dbField || this.camelToSnakeCase(this.field);
    return {
      query: `${dbFieldName} ${this.operator} ?`,
      params: [this.value],
    };
  }

  isSatisfiedBy(entity: T): boolean {
    const entityValue = (entity as Record<string, unknown>)[this.field];
    const ev = entityValue as number;
    const sv = this.value as number;

    switch (this.operator) {
      case '>':
        return ev > sv;
      case '<':
        return ev < sv;
      case '>=':
        return ev >= sv;
      case '<=':
        return ev <= sv;
      case '!=':
        return entityValue !== this.value;
      case 'LIKE': {
        const pattern = String(this.value).replace(/%/g, '.*');
        return new RegExp(pattern, 'i').test(String(entityValue));
      }
      default:
        return false;
    }
  }

  private camelToSnakeCase(str: string): string {
    return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
  }
}
