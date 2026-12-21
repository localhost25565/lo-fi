/** A portion of food on the ground (or sinking in a tank). Pooled: never made during play. */
export class Food {
  active = false;
  x = 0;
  y = 0;
  z = 0;
  /** How much is left, in "fullness" (a pet's food need goes up by what it eats). */
  amount = 0;
  /** Seconds since it was dropped. Left too long, it spoils and dirties the habitat. */
  age = 0;

  place(x: number, y: number, z: number, amount: number): void {
    this.active = true;
    this.x = x;
    this.y = y;
    this.z = z;
    this.amount = amount;
    this.age = 0;
  }

  clear(): void {
    this.active = false;
    this.amount = 0;
  }
}
