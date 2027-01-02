<?php

namespace SilverStripe\TinyMCE\Tests;

use PHPUnit\Framework\Attributes\DataProvider;
use SilverStripe\Admin\ComponentRegistry;
use SilverStripe\Dev\SapphireTest;
use SilverStripe\TinyMCE\TinyMCEConfig;

class TinyMCEInsertDialogsTest extends SapphireTest
{
    private const MEDIA_FACTORY = 'SilverStripe\AssetAdmin\Forms\InsertMediaFormFactory';

    protected $usesDatabase = true;

    public static function provideMediaDialogIsForTheCodeOfTheFilesSection(): array
    {
        return [
            'an administrator' => [
                'permission' => 'ADMIN',
                'hasDialog' => true,
            ],
            'the code of the Files section' => [
                'permission' => 'CMS_ACCESS_AssetAdmin',
                'hasDialog' => true,
            ],
            'the code of the Pages section' => [
                'permission' => 'CMS_ACCESS_CMSMain',
                'hasDialog' => false,
            ],
            'nobody logged in' => [
                'permission' => null,
                'hasDialog' => false,
            ],
        ];
    }

    #[DataProvider('provideMediaDialogIsForTheCodeOfTheFilesSection')]
    public function testMediaDialogIsForTheCodeOfTheFilesSection(?string $permission, bool $hasDialog): void
    {
        if ($permission === null) {
            $this->logOut();
        } else {
            $this->logInWithPermission($permission);
        }
        $data = (new TinyMCEConfig())->getConfigSchemaData();
        $this->assertArrayHasKey('attributes', $data);
        $this->assertArrayHasKey('linkMenu', $data);
        if ($hasDialog) {
            $this->assertSame(TinyMCEInsertDialogsTest::MEDIA_FACTORY, $data['insertDialogs']['media'] ?? null);
        } else {
            $this->assertArrayNotHasKey('insertDialogs', $data);
        }
    }

    public function testTheRegistryHasAComponentForTheClassOfTheMediaDialog(): void
    {
        $urls = ComponentRegistry::create(false)->getComponentUrls();
        $this->assertArrayHasKey(TinyMCEInsertDialogsTest::MEDIA_FACTORY, $urls);
        $this->assertStringContainsString(
            'silverstripe/asset-admin/client/dist/esm/dialogs/InsertMediaDialog.js',
            $urls[TinyMCEInsertDialogsTest::MEDIA_FACTORY]
        );
    }
}
