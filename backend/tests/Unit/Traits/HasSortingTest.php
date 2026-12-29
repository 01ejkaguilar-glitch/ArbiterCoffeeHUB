<?php

namespace Tests\Unit\Traits;

use App\Traits\HasSorting;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Mockery;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/**
 * Stub class to test the HasSorting trait
 */
class HasSortingTestStub
{
    use HasSorting;
}

class HasSortingTest extends TestCase
{
    #[Test]
    public function it_applies_sorting_with_valid_column_and_order()
    {
        $stub = new HasSortingTestStub();
        $query = Mockery::mock(Builder::class);
        $query->shouldReceive('orderBy')
            ->with('name', 'asc')
            ->once()
            ->andReturnSelf();

        $request = Mockery::mock(Request::class);
        $request->shouldReceive('get')
            ->with('sort_by', 'created_at')
            ->andReturn('name');
        $request->shouldReceive('get')
            ->with('sort_order', 'desc')
            ->andReturn('asc');

        $stub->applySorting($query, $request);

        $this->assertTrue(true);
    }

    #[Test]
    public function it_defaults_to_created_at_desc_when_no_parameters_provided()
    {
        $stub = new HasSortingTestStub();
        $query = Mockery::mock(Builder::class);
        $query->shouldReceive('orderBy')
            ->with('created_at', 'desc')
            ->once()
            ->andReturnSelf();

        $request = Mockery::mock(Request::class);
        $request->shouldReceive('get')
            ->with('sort_by', 'created_at')
            ->andReturn(null);
        $request->shouldReceive('get')
            ->with('sort_order', 'desc')
            ->andReturn(null);

        $stub->applySorting($query, $request);

        $this->assertTrue(true);
    }

    #[Test]
    public function it_ignores_invalid_sort_columns_and_defaults_to_created_at()
    {
        $stub = new HasSortingTestStub();
        $query = Mockery::mock(Builder::class);
        $query->shouldReceive('orderBy')
            ->with('created_at', 'asc')
            ->once()
            ->andReturnSelf();

        $request = Mockery::mock(Request::class);
        $request->shouldReceive('get')
            ->with('sort_by', 'created_at')
            ->andReturn('invalid_column');
        $request->shouldReceive('get')
            ->with('sort_order', 'desc')
            ->andReturn('asc');

        $stub->applySorting($query, $request);

        $this->assertTrue(true);
    }

    #[Test]
    public function it_allows_only_specified_sort_columns()
    {
        $stub = new HasSortingTestStub();
        $allowedColumns = ['id', 'name', 'price', 'created_at', 'updated_at'];

        foreach ($allowedColumns as $column) {
            $query = Mockery::mock(Builder::class);
            $query->shouldReceive('orderBy')
                ->with($column, 'asc')
                ->once()
                ->andReturnSelf();

            $request = Mockery::mock(Request::class);
            $request->shouldReceive('get')
                ->with('sort_by', 'created_at')
                ->andReturn($column);
            $request->shouldReceive('get')
                ->with('sort_order', 'desc')
                ->andReturn('asc');

            $stub->applySorting($query, $request);

            $this->assertTrue(true);
        }
    }

    #[Test]
    public function it_handles_case_insensitive_sort_orders()
    {
        $stub = new HasSortingTestStub();
        $query = Mockery::mock(Builder::class);
        $query->shouldReceive('orderBy')
            ->with('name', 'ASC')
            ->once()
            ->andReturnSelf();

        $request = Mockery::mock(Request::class);
        $request->shouldReceive('get')
            ->with('sort_by', 'created_at')
            ->andReturn('name');
        $request->shouldReceive('get')
            ->with('sort_order', 'desc')
            ->andReturn('ASC');

        $stub->applySorting($query, $request);

        $this->assertTrue(true);
    }

    #[Test]
    public function it_defaults_to_desc_when_sort_order_is_empty()
    {
        $stub = new HasSortingTestStub();
        $query = Mockery::mock(Builder::class);
        $query->shouldReceive('orderBy')
            ->with('name', 'desc')
            ->once()
            ->andReturnSelf();

        $request = Mockery::mock(Request::class);
        $request->shouldReceive('get')
            ->with('sort_by', 'created_at')
            ->andReturn('name');
        $request->shouldReceive('get')
            ->with('sort_order', 'desc')
            ->andReturn('');

        $stub->applySorting($query, $request);

        $this->assertTrue(true);
    }
}
