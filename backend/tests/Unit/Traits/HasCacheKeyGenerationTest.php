<?php

namespace Tests\Unit\Traits;

use App\Traits\HasCacheKeyGeneration;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/**
 * Stub class to expose protected HasCacheKeyGeneration trait methods for testing
 */
class HasCacheKeyGenerationTestStub
{
    use HasCacheKeyGeneration {
        generateCacheKey as public;
        generateProductListCacheKey as public;
        generateProductCacheKey as public;
        generateUserCacheKey as public;
        generateAnalyticsCacheKey as public;
    }
}

class HasCacheKeyGenerationTest extends TestCase
{
    #[Test]
    public function it_generates_cache_key_with_base_key_only()
    {
        $stub = new HasCacheKeyGenerationTestStub();
        $baseKey = 'test_key';

        $result = $stub->generateCacheKey($baseKey);

        $this->assertEquals($baseKey . '_' . md5(json_encode([])), $result);
    }

    #[Test]
    public function it_generates_cache_key_with_base_key_and_data()
    {
        $stub = new HasCacheKeyGenerationTestStub();
        $baseKey = 'test_key';
        $data = ['id' => 1, 'name' => 'test'];

        $result = $stub->generateCacheKey($baseKey, $data);

        $this->assertEquals($baseKey . '_' . md5(json_encode($data)), $result);
    }

    #[Test]
    public function it_generates_same_cache_key_for_same_data()
    {
        $stub = new HasCacheKeyGenerationTestStub();
        $baseKey = 'test_key';
        $data = ['id' => 1, 'name' => 'test'];

        $this->assertEquals(
            $stub->generateCacheKey($baseKey, $data),
            $stub->generateCacheKey($baseKey, $data)
        );
    }

    #[Test]
    public function it_generates_different_cache_key_for_different_data()
    {
        $stub = new HasCacheKeyGenerationTestStub();
        $baseKey = 'test_key';

        $this->assertNotEquals(
            $stub->generateCacheKey($baseKey, ['id' => 1, 'name' => 'test']),
            $stub->generateCacheKey($baseKey, ['id' => 2, 'name' => 'test'])
        );
    }

    #[Test]
    public function it_generates_same_cache_key_regardless_of_key_order()
    {
        $stub = new HasCacheKeyGenerationTestStub();
        $baseKey = 'test_key';

        $this->assertEquals(
            $stub->generateCacheKey($baseKey, ['id' => 1, 'name' => 'test']),
            $stub->generateCacheKey($baseKey, ['name' => 'test', 'id' => 1])
        );
    }

    #[Test]
    public function it_handles_empty_array_data()
    {
        $stub = new HasCacheKeyGenerationTestStub();
        $baseKey = 'test_key';

        $this->assertEquals(
            $baseKey . '_' . md5(json_encode([])),
            $stub->generateCacheKey($baseKey, [])
        );
    }

    #[Test]
    public function it_generates_convenience_cache_keys()
    {
        $stub = new HasCacheKeyGenerationTestStub();

        $this->assertStringStartsWith('products_list_', $stub->generateProductListCacheKey(['page' => 1]));
        $this->assertStringStartsWith('product_', $stub->generateProductCacheKey(42));
        $this->assertEquals(
            $stub->generateCacheKey('user', ['user_id' => 7, 'type' => 'preferences', 'theme' => 'dark']),
            $stub->generateUserCacheKey(7, 'preferences', ['theme' => 'dark'])
        );
        $this->assertEquals(
            $stub->generateCacheKey('analytics', ['report_type' => 'sales', 'time_period' => 'daily', 'page' => 2]),
            $stub->generateAnalyticsCacheKey('sales', 'daily', ['page' => 2])
        );
    }
}
