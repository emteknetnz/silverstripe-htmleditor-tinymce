<?php

use SilverStripe\Core\Manifest\ModuleLoader;
use SilverStripe\Forms\HTMLEditor\HTMLEditorConfig;
use SilverStripe\TinyMCE\TinyMCEConfig;

// Avoid creating global variables
call_user_func(function () {
    $editorConfig = HTMLEditorConfig::get('cms');

    if (!$editorConfig instanceof TinyMCEConfig) {
        return;
    }

    $editorConfig->setOptions([
        'friendly_name' => 'Default CMS',
        'priority' => '50',
        'skin' => 'silverstripe',
        'contextmenu' => "searchreplace | sslink anchor ssmedia ssembed inserttable | cell row column deletetable",
        'use_native_selects' => false,
    ]);
    $editorConfig->insertButtonsAfter('table', 'anchor');

    $moduleManifest = ModuleLoader::inst()->getManifest();

    // Move the anchor button to be after the link button if silverstripe/admin is installed
    if ($moduleManifest->moduleExists('silverstripe/admin')) {
        $editorConfig->removeButtons('anchor');
        $editorConfig->insertButtonsAfter('sslink', 'anchor');
    }

    // Add the asset buttons if silverstripe/asset-admin is installed
    if ($moduleManifest->moduleExists('silverstripe/asset-admin')) {
        $editorConfig->insertButtonsAfter('table', 'ssmedia');
        $editorConfig->insertButtonsAfter('ssmedia', 'ssembed');
    }
});
