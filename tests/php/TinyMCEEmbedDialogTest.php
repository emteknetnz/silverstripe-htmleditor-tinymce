<?php

namespace SilverStripe\TinyMCE\Tests;

use PHPUnit\Framework\Attributes\DataProvider;
use SilverStripe\Admin\ComponentRegistry;
use SilverStripe\Core\Config\Config;
use SilverStripe\Dev\SapphireTest;
use SilverStripe\TinyMCE\TinyMCEConfig;

class TinyMCEEmbedDialogTest extends SapphireTest
{
    private const MEDIA_FACTORY = 'SilverStripe\AssetAdmin\Forms\InsertMediaFormFactory';

    private const EMBED_FACTORY = 'SilverStripe\AssetAdmin\Forms\RemoteFileFormFactory';

    protected $usesDatabase = true;

    public static function provideEmbedDialogIsForTheCodeOfTheFilesSection(): array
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

    #[DataProvider('provideEmbedDialogIsForTheCodeOfTheFilesSection')]
    public function testEmbedDialogIsForTheCodeOfTheFilesSection(?string $permission, bool $hasDialog): void
    {
        if ($permission === null) {
            $this->logOut();
        } else {
            $this->logInWithPermission($permission);
        }
        $data = (new TinyMCEConfig())->getConfigSchemaData();
        if ($hasDialog) {
            $this->assertSame(
                [
                    'media' => TinyMCEEmbedDialogTest::MEDIA_FACTORY,
                    'embed' => TinyMCEEmbedDialogTest::EMBED_FACTORY,
                ],
                $data['insertDialogs'] ?? null
            );
        } else {
            $this->assertArrayNotHasKey('insertDialogs', $data);
        }
    }

    public function testWithEmbedsOffTheMediaDialogIsAlone(): void
    {
        $this->logInWithPermission('ADMIN');
        Config::modify()->set(TinyMCEEmbedDialogTest::EMBED_FACTORY, 'enabled', false);
        $data = (new TinyMCEConfig())->getConfigSchemaData();
        $this->assertSame(['media' => TinyMCEEmbedDialogTest::MEDIA_FACTORY], $data['insertDialogs'] ?? null);
    }

    public function testTheRegistryHasAComponentForTheClassOfTheEmbedDialog(): void
    {
        $urls = ComponentRegistry::create(false)->getComponentUrls();
        $this->assertArrayHasKey(TinyMCEEmbedDialogTest::EMBED_FACTORY, $urls);
        $this->assertStringContainsString(
            'silverstripe/asset-admin/client/dist/esm/dialogs/InsertEmbedDialog.js',
            $urls[TinyMCEEmbedDialogTest::EMBED_FACTORY]
        );
    }
}
